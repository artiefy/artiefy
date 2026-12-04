import { and, eq, sql } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  projectActivities,
  projectActivityDeliveries,
  projectActivityMessages,
  projects,
  specificObjectives,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import type { DeliveryReview } from '~/lib/projects/deliveryReview';
import type { PlanDeliveryUploadSource } from '~/lib/projects/planDelivery';

export interface PlanActivityForDelivery {
  id: number;
  projectId: number;
  status: 'pendiente' | 'en_progreso';
  title: string;
  description: string;
  expectedResult: string;
  objectiveTitle: string;
  projectTitle: string;
  /** File of the deliverable being replaced, removed once the new one is saved. */
  previousFileKey: string | null;
}

export type PlanActivityAccess =
  | { ok: true; activity: PlanActivityForDelivery }
  | { ok: false; status: 403 | 404 | 409; error: string };

/**
 * The activity a person is about to deliver, when they may deliver it: it
 * belongs to a project created by Artie (its status is set), the person
 * created the project, and it is not completed yet.
 */
export async function getPlanActivityForDelivery({
  projectId,
  activityId,
  userId,
}: {
  projectId: number;
  activityId: number;
  userId: string;
}): Promise<PlanActivityAccess> {
  const [row] = await withRetry(() =>
    db
      .select({
        id: projectActivities.id,
        projectId: projectActivities.projectId,
        status: projectActivities.status,
        title: projectActivities.title,
        description: projectActivities.description,
        expectedResult: projectActivities.expectedResult,
        objectiveTitle: specificObjectives.title,
        objectiveDescription: specificObjectives.description,
        projectTitle: projects.name,
        ownerId: projects.userId,
      })
      .from(projectActivities)
      .innerJoin(projects, eq(projects.id, projectActivities.projectId))
      .leftJoin(
        specificObjectives,
        eq(specificObjectives.id, projectActivities.objectiveId)
      )
      .where(
        and(
          eq(projectActivities.id, activityId),
          eq(projectActivities.projectId, projectId)
        )
      )
      .limit(1)
  );

  if (!row?.status) {
    return { ok: false, status: 404, error: 'Actividad no encontrada.' };
  }
  if (row.ownerId !== userId) {
    return {
      ok: false,
      status: 403,
      error: 'Solo quien creó el proyecto puede entregar sus actividades.',
    };
  }
  if (row.status === 'completado') {
    return {
      ok: false,
      status: 409,
      error: 'Esta actividad ya está completada.',
    };
  }

  const [previous] = await withRetry(() =>
    db
      .select({ documentKey: projectActivityDeliveries.documentKey })
      .from(projectActivityDeliveries)
      .where(
        and(
          eq(projectActivityDeliveries.activityId, activityId),
          eq(projectActivityDeliveries.userId, userId)
        )
      )
      .limit(1)
  );

  return {
    ok: true,
    activity: {
      id: row.id,
      projectId: row.projectId,
      status: row.status === 'en_progreso' ? 'en_progreso' : 'pendiente',
      title: row.title ?? row.description,
      description: row.title ? row.description : '',
      expectedResult: row.expectedResult ?? '',
      objectiveTitle: row.objectiveTitle ?? row.objectiveDescription ?? '',
      projectTitle: row.projectTitle,
      previousFileKey: previous?.documentKey ?? null,
    },
  };
}

/** The delivered file of an activity, for the person who created the project. */
export async function getPlanDeliveryFile({
  projectId,
  activityId,
  userId,
}: {
  projectId: number;
  activityId: number;
  userId: string;
}): Promise<{ key: string; name: string } | null> {
  const [row] = await withRetry(() =>
    db
      .select({
        key: projectActivityDeliveries.documentKey,
        name: projectActivityDeliveries.documentName,
      })
      .from(projectActivityDeliveries)
      .innerJoin(
        projectActivities,
        eq(projectActivities.id, projectActivityDeliveries.activityId)
      )
      .innerJoin(projects, eq(projects.id, projectActivities.projectId))
      .where(
        and(
          eq(projectActivityDeliveries.activityId, activityId),
          eq(projectActivityDeliveries.userId, userId),
          eq(projectActivities.projectId, projectId),
          eq(projects.userId, userId)
        )
      )
      .limit(1)
  );
  return row?.key ? { key: row.key, name: row.name ?? 'entrega' } : null;
}

export interface PlanDeliveryRecord {
  source: PlanDeliveryUploadSource;
  text: string | null;
  url: string | null;
  file: { key: string; name: string } | null;
}

/**
 * Saves the deliverable as the activity's single delivery row, replacing
 * the previous one, waiting for the Coach review. Delivering also starts a
 * pending activity. Returns the delivery time, which identifies this
 * deliverable for its review, or null when an approved delivery is already
 * there (another delivery completed the activity in the meantime).
 */
export async function savePlanDelivery(
  activity: PlanActivityForDelivery,
  userId: string,
  record: PlanDeliveryRecord
): Promise<Date | null> {
  const now = new Date();
  const fields = {
    entregado: true,
    aprobado: false,
    source: record.source,
    contentText: record.text,
    linkUrl: record.url,
    documentKey: record.file?.key ?? null,
    documentName: record.file?.name ?? null,
    imageKey: null,
    imageName: null,
    videoKey: null,
    videoName: null,
    compressedFileKey: null,
    compressedFileName: null,
    entregaUrl: null,
    comentario: null,
    fileTypes: null,
    totalFiles: record.file ? 1 : 0,
    feedback: null,
    reviewStatus: 'pendiente' as const,
    reviewedAt: null,
    aprobadoAt: null,
    entregadoAt: now,
    updatedAt: now,
  };

  const saved = await db
    .insert(projectActivityDeliveries)
    .values({ activityId: activity.id, userId, ...fields })
    .onConflictDoUpdate({
      target: [
        projectActivityDeliveries.activityId,
        projectActivityDeliveries.userId,
      ],
      set: fields,
      setWhere: sql`${projectActivityDeliveries.reviewStatus} is distinct from 'aprobada'`,
    })
    .returning({ id: projectActivityDeliveries.id });
  if (saved.length === 0) return null;

  if (activity.status === 'pendiente') {
    await db
      .update(projectActivities)
      .set({ status: 'en_progreso' })
      .where(eq(projectActivities.id, activity.id));
  }
  return now;
}

/**
 * Keeps a deliverable that does not meet the expected result: the activity
 * stays in progress and the Coach says what is missing in its chat. Nothing
 * is written when a newer delivery replaced the reviewed one.
 */
export async function rejectPlanDelivery(
  activity: PlanActivityForDelivery,
  userId: string,
  review: DeliveryReview,
  deliveredAt: Date
): Promise<void> {
  const now = new Date();
  const updated = await db
    .update(projectActivityDeliveries)
    .set({
      reviewStatus: 'rechazada',
      aprobado: false,
      feedback: review.feedback,
      reviewedAt: now,
      updatedAt: now,
    })
    .where(
      and(
        eq(projectActivityDeliveries.activityId, activity.id),
        eq(projectActivityDeliveries.userId, userId),
        eq(projectActivityDeliveries.entregadoAt, deliveredAt),
        eq(projectActivityDeliveries.reviewStatus, 'pendiente')
      )
    )
    .returning({ id: projectActivityDeliveries.id });
  if (updated.length === 0) return;

  await db.insert(projectActivityMessages).values({
    projectId: activity.projectId,
    activityId: activity.id,
    userId,
    kind: 'revision',
    content: review.feedback,
  });
}
