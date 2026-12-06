import { and, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyActivities,
  academyActivityGrades,
  academyGrupoAsistencia,
  academyGrupoEstudiantes,
  academyGrupos,
  academyGrupoSesiones,
  academyLessons,
} from '~/server/db/schema';

import { miAprendizaje } from './aula';
import { codigoConstancia } from './certificados';
import { membresia } from './usuarios';

import 'server-only';

// Hoja de vida académica del estudiante (requisito 3.10): cursos con avance
// y nota final ponderada, asistencia por grupo y constancias con su código.
// Se descarga aunque tenga cuotas vencidas (7.1).

export interface HistorialAcademico {
  cursos: {
    id: number;
    titulo: string;
    avance: number;
    notaFinal: number | null;
    notas: { actividad: string; porcentaje: number | null; nota: number }[];
    constancia: string | null;
  }[];
  asistencia: {
    grupo: string;
    sesiones: number;
    presentes: number;
    tardes: number;
    ausentes: number;
    excusas: number;
    porcentaje: number | null;
  }[];
}

const opcional = <T>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);

export async function historialAcademico(
  academyId: number,
  userId: string
): Promise<HistorialAcademico> {
  const [{ courses }, cuenta] = await Promise.all([
    miAprendizaje(academyId, userId),
    membresia(academyId, userId),
  ]);
  const courseIds = courses.map((c) => c.id);

  const [notas, grupos] = await Promise.all([
    courseIds.length
      ? opcional(
          db
            .select({
              courseId: academyLessons.courseId,
              actividad: academyActivities.title,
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
                eq(academyActivityGrades.userId, userId),
                inArray(academyLessons.courseId, courseIds)
              )
            )
        )
      : Promise.resolve([]),
    opcional(
      db
        .select({ id: academyGrupos.id, nombre: academyGrupos.nombre })
        .from(academyGrupoEstudiantes)
        .innerJoin(
          academyGrupos,
          eq(academyGrupos.id, academyGrupoEstudiantes.grupoId)
        )
        .where(
          and(
            eq(academyGrupos.academyId, academyId),
            eq(academyGrupoEstudiantes.userId, userId)
          )
        )
    ),
  ]);

  const sesiones = grupos.length
    ? await opcional(
        db
          .select({
            grupoId: academyGrupoSesiones.grupoId,
            estado: academyGrupoAsistencia.estado,
          })
          .from(academyGrupoSesiones)
          .leftJoin(
            academyGrupoAsistencia,
            and(
              eq(academyGrupoAsistencia.sesionId, academyGrupoSesiones.id),
              eq(academyGrupoAsistencia.userId, userId)
            )
          )
          .where(
            inArray(
              academyGrupoSesiones.grupoId,
              grupos.map((g) => g.id)
            )
          )
      )
    : [];

  return {
    cursos: courses.map((c) => {
      const deCurso = notas
        .filter((n) => n.courseId === c.id && n.nota != null)
        .map((n) => ({
          actividad: n.actividad,
          porcentaje: n.porcentaje,
          nota: Number(n.nota),
        }));
      const conPeso = deCurso.filter((n) => (n.porcentaje ?? 0) > 0);
      const notaFinal = conPeso.length
        ? conPeso.reduce((t, n) => t + n.nota * (n.porcentaje! / 100), 0)
        : deCurso.length
          ? deCurso.reduce((t, n) => t + n.nota, 0) / deCurso.length
          : null;
      return {
        id: c.id,
        titulo: c.title,
        avance: c.progress,
        notaFinal: notaFinal == null ? null : Math.round(notaFinal * 100) / 100,
        notas: deCurso,
        constancia:
          c.progress >= 100 && cuenta
            ? codigoConstancia(academyId, cuenta.id, c.id)
            : null,
      };
    }),
    asistencia: grupos.map((g) => {
      const s = sesiones.filter((x) => x.grupoId === g.id);
      const cuenta = (e: string) => s.filter((x) => x.estado === e).length;
      const presentes = cuenta('presente');
      const tardes = cuenta('tarde');
      const excusas = cuenta('excusa');
      const ausentes = cuenta('ausente');
      // Las excusas no cuentan en contra; las sesiones sin marcar tampoco.
      const base = presentes + tardes + ausentes;
      return {
        grupo: g.nombre,
        sesiones: s.length,
        presentes,
        tardes,
        ausentes,
        excusas,
        porcentaje: base
          ? Math.round(((presentes + tardes) / base) * 100)
          : null,
      };
    }),
  };
}
