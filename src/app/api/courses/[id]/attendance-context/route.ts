import { asc, eq, inArray, or } from 'drizzle-orm';
import { type NextRequest, NextResponse } from 'next/server';
import { db } from '~/server/db';
import { grupoCursos, grupoEstudiantes, grupos } from '~/server/db/schema';
import { esAdministradorDeGrupos } from '~/server/lib/grupo-asistencia-access';
import { isCourseOwnedByEducator } from '~/server/queries/educatorCourseAccess';
import { getApiSession } from '~/server/utils/apiAuth';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getApiSession();
  if (!session.userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  if (!esAdministradorDeGrupos(session.role) && session.role !== 'educador') {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  const courseId = Number((await params).id);
  if (!Number.isInteger(courseId) || courseId <= 0) {
    return NextResponse.json({ error: 'courseId inválido' }, { status: 400 });
  }
  if (
    session.role === 'educador' &&
    !(await isCourseOwnedByEducator(courseId, session.userId))
  ) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 403 });
  }

  try {
    const rows = await db
      .selectDistinct({ id: grupos.id, nombre: grupos.nombre })
      .from(grupos)
      .leftJoin(grupoCursos, eq(grupoCursos.grupoId, grupos.id))
      .where(
        or(eq(grupoCursos.courseId, courseId), eq(grupos.courseId, courseId))
      )
      .orderBy(asc(grupos.id));

    // Estudiantes de cada hoja: las notas del curso muestran solo los del
    // grupo, no a todos los matriculados en el curso.
    const miembros =
      rows.length > 0
        ? await db
            .select({
              grupoId: grupoEstudiantes.grupoId,
              userId: grupoEstudiantes.userId,
            })
            .from(grupoEstudiantes)
            .where(
              inArray(
                grupoEstudiantes.grupoId,
                rows.map((r) => r.id)
              )
            )
        : [];
    const porHoja = new Map<number, string[]>();
    for (const m of miembros) {
      const lista = porHoja.get(m.grupoId) ?? [];
      lista.push(m.userId);
      porHoja.set(m.grupoId, lista);
    }

    return NextResponse.json({
      groups: rows.map((r) => ({ ...r, miembros: porHoja.get(r.id) ?? [] })),
      canAdminister: esAdministradorDeGrupos(session.role),
    });
  } catch (error) {
    console.error('[GRUPOS] attendance context:', error);
    return NextResponse.json(
      { error: 'No se pudo consultar la hoja de asistencia' },
      { status: 500 }
    );
  }
}
