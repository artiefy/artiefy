import { and, asc, count, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyCourses,
  academyEnrollments,
  academyLessons,
  academyProgramaCursos,
  academyProgramas,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { matricularEstudiantes } from './estudiantes';

import 'server-only';

// Detalle de un programa para el super-admin de una academia (como el
// detalle de programa de Artiefy): ficha, materias (sus cursos) con
// educador, clases y estudiantes, y los estudiantes matriculados en el
// programa (en al menos uno de sus cursos).

export async function detallePrograma(academyId: number, programaId: number) {
  const [programa] = await db
    .select()
    .from(academyProgramas)
    .where(
      and(
        eq(academyProgramas.id, programaId),
        eq(academyProgramas.academyId, academyId)
      )
    )
    .limit(1);
  if (!programa) throw new ErrorAcademia('Programa no encontrado', 404);

  const cursos = await db
    .select({
      id: academyCourses.id,
      title: academyCourses.title,
      coverImageKey: academyCourses.coverImageKey,
      isActive: academyCourses.isActive,
      educador: academyUsers.name,
      horas: academyProgramaCursos.horas,
    })
    .from(academyProgramaCursos)
    .innerJoin(
      academyCourses,
      eq(academyCourses.id, academyProgramaCursos.courseId)
    )
    .leftJoin(
      academyUsers,
      and(
        eq(academyUsers.userId, academyCourses.instructor),
        eq(academyUsers.academyId, academyId)
      )
    )
    .where(eq(academyProgramaCursos.programaId, programaId))
    .orderBy(asc(academyProgramaCursos.orden), asc(academyCourses.title));
  const ids = cursos.map((c) => c.id);

  const [clases, matriculas] = ids.length
    ? await Promise.all([
        db
          .select({ courseId: academyLessons.courseId, n: count() })
          .from(academyLessons)
          .where(inArray(academyLessons.courseId, ids))
          .groupBy(academyLessons.courseId),
        db
          .select({
            courseId: academyEnrollments.courseId,
            userId: academyEnrollments.userId,
            name: academyUsers.name,
            email: academyUsers.email,
          })
          .from(academyEnrollments)
          .leftJoin(
            academyUsers,
            and(
              eq(academyUsers.userId, academyEnrollments.userId),
              eq(academyUsers.academyId, academyId)
            )
          )
          .where(
            and(
              eq(academyEnrollments.academyId, academyId),
              inArray(academyEnrollments.courseId, ids)
            )
          ),
      ])
    : [[], []];

  const estudiantes = new Map<
    string,
    { userId: string; nombre: string; email: string | null; cursos: number }
  >();
  for (const m of matriculas) {
    const e = estudiantes.get(m.userId) ?? {
      userId: m.userId,
      nombre: m.name ?? m.email ?? m.userId,
      email: m.email,
      cursos: 0,
    };
    e.cursos++;
    estudiantes.set(m.userId, e);
  }

  return {
    programa: {
      id: programa.id,
      title: programa.title,
      description: programa.description,
      isActive: programa.isActive,
      nombreCertificado: programa.nombreCertificado,
      tipo: programa.tipo,
      horas: programa.horas,
      registroEtdh: programa.registroEtdh,
      tipoCertificado: programa.tipoCertificado,
      estado: programa.estado,
      createdAt: programa.createdAt.toISOString(),
    },
    materias: cursos.map((c) => ({
      ...c,
      clases: clases.find((x) => x.courseId === c.id)?.n ?? 0,
      estudiantes: matriculas.filter((m) => m.courseId === c.id).length,
    })),
    estudiantes: [...estudiantes.values()].sort((a, b) =>
      a.nombre.localeCompare(b.nombre)
    ),
  };
}

/** Matricula estudiantes en todos los cursos (materias) del programa. */
export async function matricularEnPrograma(
  academyId: number,
  programaId: number,
  userIds: string[]
) {
  const { materias } = await detallePrograma(academyId, programaId);
  if (materias.length === 0) {
    throw new ErrorAcademia('El programa no tiene cursos.');
  }
  let nuevas = 0;
  for (const m of materias) {
    nuevas += await matricularEstudiantes(academyId, m.id, userIds);
  }
  return nuevas;
}
