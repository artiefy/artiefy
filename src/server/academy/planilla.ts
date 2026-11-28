import { and, asc, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  ACADEMY_ASISTENCIA,
  academyCourses,
  academyEspacios,
  academyEstudianteDatos,
  academyGrupoAsistencia,
  academyGrupoEstudiantes,
  academyGrupos,
  academyGrupoSesiones,
  academyHorarios,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Planilla de asistencia de un grupo de la academia (como la planilla de
// grupos de Artiefy): estudiantes del grupo, fechas de clase y la marca de
// cada uno (presente, ausente, tarde, excusa). SQL: academy_planilla.sql.

type Estado = (typeof ACADEMY_ASISTENCIA)[number];
const esEstado = (v: unknown): v is Estado =>
  typeof v === 'string' &&
  (ACADEMY_ASISTENCIA as readonly string[]).includes(v);

async function grupoDe(academyId: number, grupoId: number) {
  const [g] = await db
    .select({
      id: academyGrupos.id,
      nombre: academyGrupos.nombre,
      courseId: academyGrupos.courseId,
      curso: academyCourses.title,
      instructor: academyCourses.instructor,
      horario: academyHorarios.name,
      espacio: academyEspacios.name,
    })
    .from(academyGrupos)
    .leftJoin(academyCourses, eq(academyCourses.id, academyGrupos.courseId))
    .leftJoin(academyHorarios, eq(academyHorarios.id, academyCourses.horarioId))
    .leftJoin(academyEspacios, eq(academyEspacios.id, academyCourses.espacioId))
    .where(
      and(eq(academyGrupos.id, grupoId), eq(academyGrupos.academyId, academyId))
    )
    .limit(1);
  if (!g) throw new ErrorAcademia('Grupo no encontrado', 404);
  return g;
}

export async function planillaGrupo(academyId: number, grupoId: number) {
  const grupo = await grupoDe(academyId, grupoId);
  const [miembros, sesiones, educador] = await Promise.all([
    db
      .select({
        userId: academyGrupoEstudiantes.userId,
        name: academyUsers.name,
        email: academyUsers.email,
        datos: academyEstudianteDatos.datos,
      })
      .from(academyGrupoEstudiantes)
      .leftJoin(
        academyUsers,
        and(
          eq(academyUsers.userId, academyGrupoEstudiantes.userId),
          eq(academyUsers.academyId, academyId)
        )
      )
      .leftJoin(
        academyEstudianteDatos,
        and(
          eq(academyEstudianteDatos.userId, academyGrupoEstudiantes.userId),
          eq(academyEstudianteDatos.academyId, academyId)
        )
      )
      .where(eq(academyGrupoEstudiantes.grupoId, grupoId))
      .orderBy(asc(academyUsers.name))
      .catch(() => []),
    db
      .select({
        id: academyGrupoSesiones.id,
        fecha: academyGrupoSesiones.fecha,
        titulo: academyGrupoSesiones.titulo,
      })
      .from(academyGrupoSesiones)
      .where(eq(academyGrupoSesiones.grupoId, grupoId))
      .orderBy(asc(academyGrupoSesiones.fecha), asc(academyGrupoSesiones.id))
      .catch(() => []),
    grupo.instructor
      ? db
          .select({ name: academyUsers.name })
          .from(academyUsers)
          .where(
            and(
              eq(academyUsers.userId, grupo.instructor),
              eq(academyUsers.academyId, academyId)
            )
          )
          .limit(1)
      : Promise.resolve([]),
  ]);
  const marcas = sesiones.length
    ? await db
        .select({
          sesionId: academyGrupoAsistencia.sesionId,
          userId: academyGrupoAsistencia.userId,
          estado: academyGrupoAsistencia.estado,
        })
        .from(academyGrupoAsistencia)
        .where(
          inArray(
            academyGrupoAsistencia.sesionId,
            sesiones.map((s) => s.id)
          )
        )
        .catch(() => [])
    : [];
  const asistencia: Record<number, Record<string, Estado>> = {};
  for (const m of marcas) {
    (asistencia[m.sesionId] ??= {})[m.userId] = m.estado;
  }
  const dato = (d: unknown, k: string) => {
    const v = (d as Record<string, unknown> | null)?.[k];
    return typeof v === 'string' ? v : null;
  };
  return {
    grupo: {
      id: grupo.id,
      nombre: grupo.nombre,
      curso: grupo.curso,
      educador: educador[0]?.name ?? null,
      horario: grupo.horario,
      espacio: grupo.espacio,
    },
    miembros: miembros.map((m) => ({
      userId: m.userId,
      nombre: m.name ?? m.email ?? m.userId,
      email: m.email,
      documento: dato(m.datos, 'numero_documento'),
      telefono: dato(m.datos, 'telefono'),
    })),
    sesiones,
    asistencia,
  };
}

export async function agregarSesion(
  academyId: number,
  grupoId: number,
  body: Record<string, unknown>
) {
  await grupoDe(academyId, grupoId);
  const fecha = typeof body.fecha === 'string' ? body.fecha : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) {
    throw new ErrorAcademia('Elige la fecha de la clase.');
  }
  const titulo =
    typeof body.titulo === 'string' ? body.titulo.trim().slice(0, 120) : '';
  await db
    .insert(academyGrupoSesiones)
    .values({ academyId, grupoId, fecha, titulo: titulo || null });
}

export async function quitarSesion(
  academyId: number,
  grupoId: number,
  sesionId: number
) {
  await db
    .delete(academyGrupoSesiones)
    .where(
      and(
        eq(academyGrupoSesiones.id, sesionId),
        eq(academyGrupoSesiones.grupoId, grupoId),
        eq(academyGrupoSesiones.academyId, academyId)
      )
    );
}

/** Marca (o borra, con estado null) la asistencia de un estudiante. */
export async function marcarAsistencia(
  academyId: number,
  grupoId: number,
  body: Record<string, unknown>
) {
  const sesionId = Number(body.sesionId);
  const userId = typeof body.userId === 'string' ? body.userId : '';
  const [sesion] = await db
    .select({ id: academyGrupoSesiones.id })
    .from(academyGrupoSesiones)
    .where(
      and(
        eq(academyGrupoSesiones.id, sesionId),
        eq(academyGrupoSesiones.grupoId, grupoId),
        eq(academyGrupoSesiones.academyId, academyId)
      )
    )
    .limit(1);
  if (!sesion) throw new ErrorAcademia('Fecha no encontrada', 404);
  const [miembro] = await db
    .select({ id: academyGrupoEstudiantes.id })
    .from(academyGrupoEstudiantes)
    .where(
      and(
        eq(academyGrupoEstudiantes.grupoId, grupoId),
        eq(academyGrupoEstudiantes.userId, userId)
      )
    )
    .limit(1);
  if (!miembro) throw new ErrorAcademia('El estudiante no está en el grupo.');
  if (body.estado == null) {
    await db
      .delete(academyGrupoAsistencia)
      .where(
        and(
          eq(academyGrupoAsistencia.sesionId, sesionId),
          eq(academyGrupoAsistencia.userId, userId)
        )
      );
    return;
  }
  if (!esEstado(body.estado)) throw new ErrorAcademia('Marca inválida.');
  const datos = { estado: body.estado, updatedAt: new Date() };
  await db
    .insert(academyGrupoAsistencia)
    .values({ sesionId, userId, ...datos })
    .onConflictDoUpdate({
      target: [academyGrupoAsistencia.sesionId, academyGrupoAsistencia.userId],
      set: datos,
    });
}
