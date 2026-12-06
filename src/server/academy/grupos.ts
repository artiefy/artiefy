import { and, asc, count, desc, eq, inArray, ne } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyCourses,
  academyEnrollments,
  academyGrupoEstudiantes,
  academyGrupos,
  academyUsers,
  MODALIDADES_GRUPO_ACADEMIA,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { ErrorAcademia } from './academias';

import 'server-only';

// Grupos de estudiantes de una academia. Como en Artiefy, si el grupo tiene
// curso, sus estudiantes quedan matriculados en él (academy_enrollments).
// Cada grupo tiene educador, modalidad, horario, salón o enlace, periodo
// (fechas) y cupo; el cupo se respeta al guardar el grupo y al asignar
// grupos desde la lista de estudiantes.

type Modalidad = (typeof MODALIDADES_GRUPO_ACADEMIA)[number];

export async function listarGrupos(academyId: number) {
  const [grupos, miembros] = await Promise.all([
    withRetry(() =>
      db
        .select({
          id: academyGrupos.id,
          nombre: academyGrupos.nombre,
          courseId: academyGrupos.courseId,
          curso: academyCourses.title,
          educadorId: academyGrupos.educadorId,
          modalidad: academyGrupos.modalidad,
          horario: academyGrupos.horario,
          lugar: academyGrupos.lugar,
          cupo: academyGrupos.cupo,
          fechaInicio: academyGrupos.fechaInicio,
          fechaFin: academyGrupos.fechaFin,
          createdAt: academyGrupos.createdAt,
        })
        .from(academyGrupos)
        .leftJoin(academyCourses, eq(academyCourses.id, academyGrupos.courseId))
        .where(eq(academyGrupos.academyId, academyId))
        .orderBy(desc(academyGrupos.createdAt))
    ),
    withRetry(() =>
      db
        .select({
          grupoId: academyGrupoEstudiantes.grupoId,
          userId: academyGrupoEstudiantes.userId,
          name: academyUsers.name,
          email: academyUsers.email,
        })
        .from(academyGrupoEstudiantes)
        .innerJoin(
          academyGrupos,
          eq(academyGrupos.id, academyGrupoEstudiantes.grupoId)
        )
        .leftJoin(
          academyUsers,
          and(
            eq(academyUsers.userId, academyGrupoEstudiantes.userId),
            eq(academyUsers.academyId, academyId)
          )
        )
        .where(eq(academyGrupos.academyId, academyId))
        .orderBy(asc(academyUsers.name))
    ),
  ]);
  return grupos.map((g) => ({
    ...g,
    estudiantes: miembros
      .filter((m) => m.grupoId === g.id)
      .map(({ userId, name, email }) => ({ userId, name, email })),
  }));
}

interface DatosGrupo {
  nombre: string;
  courseId: number | null;
  educadorId: string | null;
  modalidad: Modalidad | null;
  horario: string | null;
  lugar: string | null;
  cupo: number | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  userIds: string[];
}

const texto = (v: unknown, max = 300) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
function fecha(v: unknown, etiqueta: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !FECHA_RE.test(v)) {
    throw new ErrorAcademia(`${etiqueta} no es una fecha válida.`);
  }
  return v;
}

const excedeCupo = (cupo: number, n: number) =>
  new ErrorAcademia(
    `El grupo tiene cupo para ${cupo} y quedarían ${n} estudiantes. Sube el cupo o quita estudiantes.`
  );

/** Valida el cuerpo: curso y estudiantes deben ser de la academia. */
async function validar(
  academyId: number,
  body: Record<string, unknown>
): Promise<DatosGrupo> {
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!nombre) throw new ErrorAcademia('El nombre del grupo es obligatorio.');

  let courseId: number | null = null;
  if (body.courseId != null && body.courseId !== '') {
    const [curso] = await db
      .select({ id: academyCourses.id })
      .from(academyCourses)
      .where(
        and(
          eq(academyCourses.id, Number(body.courseId)),
          eq(academyCourses.academyId, academyId)
        )
      )
      .limit(1);
    if (!curso) throw new ErrorAcademia('El curso no es de esta academia.');
    courseId = curso.id;
  }

  const pedidos = Array.isArray(body.userIds)
    ? [
        ...new Set(
          body.userIds.filter((v): v is string => typeof v === 'string')
        ),
      ]
    : [];
  const validos =
    pedidos.length > 0
      ? await db
          .select({ userId: academyUsers.userId })
          .from(academyUsers)
          .where(
            and(
              eq(academyUsers.academyId, academyId),
              eq(academyUsers.role, 'estudiante'),
              inArray(academyUsers.userId, pedidos)
            )
          )
      : [];
  let educadorId: string | null = null;
  if (typeof body.educadorId === 'string' && body.educadorId) {
    const [educador] = await db
      .select({ userId: academyUsers.userId })
      .from(academyUsers)
      .where(
        and(
          eq(academyUsers.academyId, academyId),
          eq(academyUsers.role, 'educador'),
          eq(academyUsers.userId, body.educadorId)
        )
      )
      .limit(1);
    if (!educador) {
      throw new ErrorAcademia('El educador no es de esta academia.');
    }
    educadorId = educador.userId;
  }

  const modalidad =
    MODALIDADES_GRUPO_ACADEMIA.find((m) => m === body.modalidad) ?? null;
  if (body.modalidad && !modalidad) {
    throw new ErrorAcademia('Modalidad inválida.');
  }

  let cupo: number | null = null;
  if (body.cupo != null && body.cupo !== '') {
    cupo = Number(body.cupo);
    if (!Number.isInteger(cupo) || cupo <= 0 || cupo > 10000) {
      throw new ErrorAcademia('El cupo debe ser un número entero mayor que 0.');
    }
  }

  const fechaInicio = fecha(body.fechaInicio, 'La fecha de inicio');
  const fechaFin = fecha(body.fechaFin, 'La fecha de fin');
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
    throw new ErrorAcademia('La fecha de fin es anterior a la de inicio.');
  }

  const userIds = validos.map((u) => u.userId);
  if (cupo != null && userIds.length > cupo) {
    throw excedeCupo(cupo, userIds.length);
  }

  return {
    nombre: nombre.slice(0, 200),
    courseId,
    educadorId,
    modalidad,
    horario: texto(body.horario),
    lugar: texto(body.lugar, 500),
    cupo,
    fechaInicio,
    fechaFin,
    userIds,
  };
}

/**
 * Comprueba que sumar a `userId` a esos grupos no pase su cupo (para asignar
 * grupos desde la lista de estudiantes). Lanza con el primer grupo lleno.
 */
export async function verificarCupos(
  grupos: { id: number; nombre: string; cupo: number | null }[],
  userId: string
) {
  const conCupo = grupos.filter((g) => g.cupo != null);
  if (conCupo.length === 0) return;
  const ocupados = await db
    .select({ grupoId: academyGrupoEstudiantes.grupoId, n: count() })
    .from(academyGrupoEstudiantes)
    .where(
      and(
        inArray(
          academyGrupoEstudiantes.grupoId,
          conCupo.map((g) => g.id)
        ),
        ne(academyGrupoEstudiantes.userId, userId)
      )
    )
    .groupBy(academyGrupoEstudiantes.grupoId);
  for (const g of conCupo) {
    const n = ocupados.find((o) => o.grupoId === g.id)?.n ?? 0;
    if (n + 1 > g.cupo!) {
      throw new ErrorAcademia(
        `El grupo «${g.nombre}» está lleno (cupo ${g.cupo}).`
      );
    }
  }
}

async function guardarMiembros(
  academyId: number,
  grupoId: number,
  { courseId, userIds }: DatosGrupo
) {
  await db
    .delete(academyGrupoEstudiantes)
    .where(eq(academyGrupoEstudiantes.grupoId, grupoId));
  if (userIds.length === 0) return;
  await db
    .insert(academyGrupoEstudiantes)
    .values(userIds.map((userId) => ({ grupoId, userId })))
    .onConflictDoNothing();
  if (courseId != null) {
    await db
      .insert(academyEnrollments)
      .values(userIds.map((userId) => ({ academyId, courseId, userId })))
      .onConflictDoNothing();
  }
}

export async function crearGrupo(
  academyId: number,
  body: Record<string, unknown>
) {
  const datos = await validar(academyId, body);
  const { userIds: _miembros, ...columnas } = datos;
  const [nuevo] = await db
    .insert(academyGrupos)
    .values({ academyId, ...columnas })
    .returning({ id: academyGrupos.id });
  await guardarMiembros(academyId, nuevo!.id, datos);
  return { id: nuevo!.id, nombre: datos.nombre };
}

async function grupoDe(academyId: number, id: number) {
  const [fila] = await db
    .select({ id: academyGrupos.id, nombre: academyGrupos.nombre })
    .from(academyGrupos)
    .where(
      and(eq(academyGrupos.id, id), eq(academyGrupos.academyId, academyId))
    )
    .limit(1);
  if (!fila) throw new ErrorAcademia('Grupo no encontrado', 404);
  return fila;
}

export async function actualizarGrupo(
  academyId: number,
  id: number,
  body: Record<string, unknown>
) {
  await grupoDe(academyId, id);
  const datos = await validar(academyId, body);
  const { userIds: _miembros, ...columnas } = datos;
  await db.update(academyGrupos).set(columnas).where(eq(academyGrupos.id, id));
  await guardarMiembros(academyId, id, datos);
  return datos.nombre;
}

/** Borra el grupo; las matrículas de sus estudiantes en el curso se conservan. */
export async function eliminarGrupo(academyId: number, id: number) {
  const grupo = await grupoDe(academyId, id);
  await db.delete(academyGrupos).where(eq(academyGrupos.id, id));
  return grupo.nombre;
}
