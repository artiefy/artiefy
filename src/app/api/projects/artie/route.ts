import { auth } from '@clerk/nextjs/server';
import { Pool } from '@neondatabase/serverless';
import { formatInTimeZone } from 'date-fns-tz';
import { asc, eq } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';
import { NextResponse } from 'next/server';
import { env } from '~/env';
import {
  type ArtieProjectDraft,
  parseArtieProjectDraft,
} from '~/lib/agents/artieActions';
import { checkArtieDraft } from '~/lib/projects/artieDraftPlan';
import { buildSchedule, initialStatus } from '~/lib/projects/projectPlan';
import { getProjectCreationAccess } from '~/server/actions/estudiantes/projects/projectCreationAccess';
import { db } from '~/server/db';
import * as schema from '~/server/db/schema';
import { ensureDbUser } from '~/server/projects/ensureDbUser';
import { stripWrappingQuotes } from '~/utils/projectTitle';

const TIMEZONE = 'America/Bogota';
const PROJECT_TYPE = 'Individual';

const respondWithError = (message: string, status: number) =>
  NextResponse.json({ error: message }, { status });

const toWorkMode = (
  draft: ArtieProjectDraft,
  fallback: unknown
): 'guided' | 'copilot' =>
  draft.modo === 'Copiloto'
    ? 'copilot'
    : draft.modo === 'Guiado'
      ? 'guided'
      : fallback === 'copilot'
        ? 'copilot'
        : 'guided';

/** Months (0-11) an activity spans, for the legacy month-based schedule. */
function monthsBetween(startDate: string, endDate: string): number[] {
  const months: number[] = [];
  const cursor = new Date(`${startDate.slice(0, 7)}-01T00:00:00Z`);
  const last = new Date(`${endDate.slice(0, 7)}-01T00:00:00Z`);
  while (cursor <= last && months.length < 12) {
    months.push(cursor.getUTCMonth());
    cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  }
  return months;
}

async function resolveCategoryId(requested: unknown): Promise<number | null> {
  if (typeof requested === 'number' && Number.isInteger(requested)) {
    const found = await db.query.categories.findFirst({
      where: eq(schema.categories.id, requested),
      columns: { id: true },
    });
    if (found) return found.id;
  }
  const first = await db.query.categories.findFirst({
    orderBy: asc(schema.categories.id),
    columns: { id: true },
  });
  return first?.id ?? null;
}

/**
 * POST /api/projects/artie — creates the project Artie drafted in the chat,
 * with its definition, objectives, activities, schedule and statuses, in one
 * transaction. A plan that breaks the structure rules is refused with 422
 * and the list of `issues`, so Artie can redo it.
 */
export async function POST(req: Request) {
  const { userId } = await auth();
  if (!userId) return respondWithError('No autorizado', 401);

  const access = await getProjectCreationAccess(userId);
  if (!access.allowed) {
    return NextResponse.json(
      { error: access.message, reason: access.reason },
      { status: 403 }
    );
  }

  // JSON only: a cross-site form cannot send it without a CORS preflight.
  if (!req.headers.get('content-type')?.startsWith('application/json')) {
    return respondWithError('Solicitud inválida', 415);
  }

  let body: Record<string, unknown>;
  try {
    const raw: unknown = await req.json();
    body =
      raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {};
  } catch {
    return respondWithError('Solicitud inválida', 400);
  }

  const draft = parseArtieProjectDraft(body.draft);
  if (!draft) return respondWithError('El proyecto no es válido', 400);

  const today = formatInTimeZone(new Date(), TIMEZONE, 'yyyy-MM-dd');
  const { plan, window: projectWindow, issues } = checkArtieDraft(draft, today);
  if (issues.length > 0) {
    return NextResponse.json(
      { error: 'El plan no cumple la estructura del proyecto', issues },
      { status: 422 }
    );
  }

  const categoryId = await resolveCategoryId(body.categoryId);
  if (categoryId === null) {
    return respondWithError('No hay categorías para el proyecto', 500);
  }

  let ownerId: string;
  try {
    ownerId = await ensureDbUser();
  } catch {
    return respondWithError('No autorizado', 401);
  }
  if (ownerId !== userId) return respondWithError('No autorizado', 401);

  const schedule = buildSchedule(
    plan,
    projectWindow.startDate,
    projectWindow.endDate
  );
  const goal =
    draft.objetivos.find((objective) => objective.es_cobro) ??
    draft.objetivos.at(-1);

  const pool = new Pool({ connectionString: env.POSTGRES_URL });
  const tx = drizzle({ client: pool, schema });

  try {
    const projectId = await tx.transaction(async (trx) => {
      const [created] = await trx
        .insert(schema.projects)
        .values({
          name: stripWrappingQuotes(draft.titulo),
          description: draft.descripcion ?? null,
          planteamiento: draft.problema || draft.titulo,
          justificacion: draft.cliente ? `Cliente: ${draft.cliente}` : '',
          objetivo_general: goal?.titulo ?? '',
          type_project: PROJECT_TYPE,
          userId,
          type: 'user',
          categoryId,
          isPublic: false,
          fecha_inicio: projectWindow.startDate,
          fecha_fin: projectWindow.endDate,
          tipo_visualizacion: 'dias',
          client: draft.cliente || null,
          clientType: draft.tipo_cliente ?? null,
          assumptions:
            draft.supuestos.length > 0 ? JSON.stringify(draft.supuestos) : null,
          projectKind: draft.tipo_proyecto ?? null,
          startingPoint: draft.punto_partida ?? null,
          workMode: toWorkMode(draft, body.mode),
          hoursPerWeek: draft.horas_semana
            ? Math.round(draft.horas_semana)
            : null,
        })
        .returning({ id: schema.projects.id });

      if (!created) throw new Error('No se pudo crear el proyecto');

      for (const [objectiveIndex, objective] of draft.objetivos.entries()) {
        const range = schedule.objectives[objectiveIndex];
        const [savedObjective] = await trx
          .insert(schema.specificObjectives)
          .values({
            projectId: created.id,
            description: objective.titulo,
            title: objective.titulo,
            expectedAchievement: objective.logro_esperado,
            startDate: range?.startDate ?? null,
            endDate: range?.endDate ?? null,
            status: initialStatus(objectiveIndex),
            position: objectiveIndex,
            isFirstCharge: Boolean(objective.es_cobro),
          })
          .returning({ id: schema.specificObjectives.id });

        if (!savedObjective) throw new Error('No se pudo crear un objetivo');

        for (const [
          activityIndex,
          activity,
        ] of objective.actividades.entries()) {
          const activityRange =
            schedule.activities[objectiveIndex]?.[activityIndex];
          const [savedActivity] = await trx
            .insert(schema.projectActivities)
            .values({
              projectId: created.id,
              objectiveId: savedObjective.id,
              description: activity.descripcion || activity.titulo,
              title: activity.titulo,
              expectedResult: activity.resultado_esperado,
              startDate: activityRange?.startDate ?? null,
              endDate: activityRange?.endDate ?? null,
              status: initialStatus(objectiveIndex, activityIndex),
              position: activityIndex,
            })
            .returning({ id: schema.projectActivities.id });

          if (!savedActivity) throw new Error('No se pudo crear una actividad');

          if (activityRange) {
            const months = monthsBetween(
              activityRange.startDate,
              activityRange.endDate
            );
            if (months.length > 0) {
              await trx.insert(schema.projectSchedule).values(
                months.map((month) => ({
                  activityId: savedActivity.id,
                  month,
                }))
              );
            }
          }
        }
      }

      return created.id;
    });

    return NextResponse.json({ id: projectId }, { status: 201 });
  } catch (error) {
    console.error('[projects/artie] create failed:', error);
    return respondWithError('No se pudo guardar el proyecto', 500);
  } finally {
    await pool.end();
  }
}
