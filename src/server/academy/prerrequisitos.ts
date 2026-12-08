import { and, asc, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyActivities,
  academyActivityGrades,
  academyCourses,
  academyEnrollments,
  academyLessons,
  academyProgramaCursos,
  academyProgramas,
} from '~/server/db/schema';

import { obtenerConfiguracion } from './configuracion';
import { notaFinal } from './reporte-academico';

import 'server-only';

// Prerrequisitos de cursos (requisito 3.2). En un programa, un curso marcado
// "requiere el anterior" solo se puede tomar con el curso anterior (por
// orden) aprobado. Aprobado = matrícula completada o nota final ponderada
// igual o mayor a la nota mínima de la academia.

export interface Prerrequisito {
  courseId: number;
  titulo: string;
}

/** Prerrequisito de cada curso de la academia (curso → cursos previos). */
export async function mapaPrerrequisitos(
  academyId: number
): Promise<Map<number, Prerrequisito[]>> {
  const filas = await db
    .select({
      programaId: academyProgramaCursos.programaId,
      courseId: academyProgramaCursos.courseId,
      orden: academyProgramaCursos.orden,
      requiereAnterior: academyProgramaCursos.requiereAnterior,
      titulo: academyCourses.title,
    })
    .from(academyProgramaCursos)
    .innerJoin(
      academyProgramas,
      eq(academyProgramas.id, academyProgramaCursos.programaId)
    )
    .innerJoin(
      academyCourses,
      eq(academyCourses.id, academyProgramaCursos.courseId)
    )
    .where(eq(academyProgramas.academyId, academyId))
    .orderBy(
      asc(academyProgramaCursos.programaId),
      asc(academyProgramaCursos.orden)
    )
    // SQL pendiente (sin requiere_anterior): sin prerrequisitos.
    .catch(() => []);

  const mapa = new Map<number, Prerrequisito[]>();
  filas.forEach((f, i) => {
    const anterior = filas[i - 1];
    if (!f.requiereAnterior || anterior?.programaId !== f.programaId) return;
    const lista = mapa.get(f.courseId) ?? [];
    if (!lista.some((p) => p.courseId === anterior.courseId)) {
      lista.push({ courseId: anterior.courseId, titulo: anterior.titulo });
    }
    mapa.set(f.courseId, lista);
  });
  return mapa;
}

/** Cursos aprobados por cada estudiante (entre los cursos dados). */
export async function aprobados(
  academyId: number,
  userIds: string[],
  courseIds: number[]
): Promise<Map<string, Set<number>>> {
  const resultado = new Map<string, Set<number>>(
    userIds.map((u) => [u, new Set<number>()])
  );
  if (!userIds.length || !courseIds.length) return resultado;

  const [config, completados, notas] = await Promise.all([
    obtenerConfiguracion(academyId),
    db
      .select({
        userId: academyEnrollments.userId,
        courseId: academyEnrollments.courseId,
      })
      .from(academyEnrollments)
      .where(
        and(
          eq(academyEnrollments.academyId, academyId),
          eq(academyEnrollments.completed, true),
          inArray(academyEnrollments.userId, userIds),
          inArray(academyEnrollments.courseId, courseIds)
        )
      ),
    db
      .select({
        userId: academyActivityGrades.userId,
        courseId: academyLessons.courseId,
        porcentaje: academyActivities.porcentaje,
        nota: academyActivityGrades.nota,
      })
      .from(academyActivityGrades)
      .innerJoin(
        academyActivities,
        eq(academyActivities.id, academyActivityGrades.activityId)
      )
      .innerJoin(
        academyLessons,
        eq(academyLessons.id, academyActivities.lessonId)
      )
      .where(
        and(
          eq(academyActivityGrades.academyId, academyId),
          inArray(academyActivityGrades.userId, userIds),
          inArray(academyLessons.courseId, courseIds)
        )
      )
      .catch(() => []),
  ]);

  for (const c of completados) resultado.get(c.userId)?.add(c.courseId);

  const porCurso = new Map<
    string,
    { nota: number; porcentaje: number | null }[]
  >();
  for (const n of notas) {
    const k = `${n.userId}|${n.courseId}`;
    porCurso.set(k, [
      ...(porCurso.get(k) ?? []),
      { nota: Number(n.nota), porcentaje: n.porcentaje },
    ]);
  }
  for (const [k, v] of porCurso) {
    const final = notaFinal(v);
    if (final == null || final < config.notaMinima) continue;
    const [userId, courseId] = k.split('|');
    resultado.get(userId!)?.add(Number(courseId));
  }
  return resultado;
}

/**
 * Prerrequisitos sin aprobar de un curso, por estudiante. Solo incluye a los
 * estudiantes a los que les falta alguno.
 */
export async function faltantes(
  academyId: number,
  courseId: number,
  userIds: string[]
): Promise<Map<string, Prerrequisito[]>> {
  const previos = (await mapaPrerrequisitos(academyId)).get(courseId) ?? [];
  const resultado = new Map<string, Prerrequisito[]>();
  if (!previos.length || !userIds.length) return resultado;
  const ok = await aprobados(
    academyId,
    userIds,
    previos.map((p) => p.courseId)
  );
  for (const u of userIds) {
    const falta = previos.filter((p) => !ok.get(u)?.has(p.courseId));
    if (falta.length) resultado.set(u, falta);
  }
  return resultado;
}

export const textoFaltantes = (falta: Prerrequisito[]) =>
  falta.map((p) => `«${p.titulo}»`).join(', ');
