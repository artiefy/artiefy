import { and, asc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyCourses, academyCursosDestacados } from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Cursos "Top" y "Destacados" de una academia (como Top / Destacados de
// Artiefy, is_top / is_featured): el super-admin los marca y el inicio del
// estudiante muestra los Top en su carrusel.

export const TIPOS_DESTACADO = ['top', 'destacado'] as const;
export type TipoDestacado = (typeof TIPOS_DESTACADO)[number];

/** Cursos de la academia con sus marcas Top / Destacado. */
export async function listarDestacados(academyId: number) {
  const [cursos, marcas] = await Promise.all([
    db
      .select({
        id: academyCourses.id,
        title: academyCourses.title,
        coverImageKey: academyCourses.coverImageKey,
        isActive: academyCourses.isActive,
      })
      .from(academyCourses)
      .where(eq(academyCourses.academyId, academyId))
      .orderBy(asc(academyCourses.title)),
    db
      .select({
        courseId: academyCursosDestacados.courseId,
        tipo: academyCursosDestacados.tipo,
      })
      .from(academyCursosDestacados)
      .where(eq(academyCursosDestacados.academyId, academyId)),
  ]);
  const tiene = (id: number, tipo: TipoDestacado) =>
    marcas.some((m) => m.courseId === id && m.tipo === tipo);
  return cursos.map((c) => ({
    ...c,
    top: tiene(c.id, 'top'),
    destacado: tiene(c.id, 'destacado'),
  }));
}

/** Ids de los cursos Top y Destacados (sin la tabla: listas vacías). */
export async function idsDestacados(academyId: number) {
  const marcas = await db
    .select({
      courseId: academyCursosDestacados.courseId,
      tipo: academyCursosDestacados.tipo,
    })
    .from(academyCursosDestacados)
    .where(eq(academyCursosDestacados.academyId, academyId))
    .catch(() => []);
  return {
    top: marcas.filter((m) => m.tipo === 'top').map((m) => m.courseId),
    destacados: marcas
      .filter((m) => m.tipo === 'destacado')
      .map((m) => m.courseId),
  };
}

export async function marcarDestacado(
  academyId: number,
  courseId: number,
  tipo: TipoDestacado,
  valor: boolean
) {
  const [curso] = await db
    .select({ id: academyCourses.id })
    .from(academyCourses)
    .where(
      and(
        eq(academyCourses.id, courseId),
        eq(academyCourses.academyId, academyId)
      )
    )
    .limit(1);
  if (!curso) throw new ErrorAcademia('Curso no encontrado', 404);
  if (valor) {
    await db
      .insert(academyCursosDestacados)
      .values({ academyId, courseId, tipo })
      .onConflictDoNothing();
  } else {
    await db
      .delete(academyCursosDestacados)
      .where(
        and(
          eq(academyCursosDestacados.academyId, academyId),
          eq(academyCursosDestacados.courseId, courseId),
          eq(academyCursosDestacados.tipo, tipo)
        )
      );
  }
}
