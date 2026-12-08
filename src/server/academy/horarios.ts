import { and, eq, inArray, ne } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyGrupoHorarios,
  academyGrupos,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Horarios de los grupos y control de choques (requisito 3.5). Cada grupo
// tiene sus franjas de clase (día y horas). Al guardar un grupo se rechaza
// que el mismo educador o el mismo salón queden en dos grupos a la misma
// hora (en fechas que se cruzan), indicando el conflicto.

export interface Franja {
  dia: number; // 1 = lunes … 7 = domingo
  horaInicio: string; // HH:MM
  horaFin: string;
}

export const DIAS = [
  '',
  'lunes',
  'martes',
  'miércoles',
  'jueves',
  'viernes',
  'sábados',
  'domingos',
];

const HORA_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

export function leerFranjas(v: unknown): Franja[] {
  if (!Array.isArray(v)) return [];
  const franjas: Franja[] = [];
  for (const x of v.slice(0, 21)) {
    const o = (x && typeof x === 'object' ? x : {}) as Record<string, unknown>;
    const dia = Number(o.dia);
    const horaInicio = typeof o.horaInicio === 'string' ? o.horaInicio : '';
    const horaFin = typeof o.horaFin === 'string' ? o.horaFin : '';
    if (!Number.isInteger(dia) || dia < 1 || dia > 7) {
      throw new ErrorAcademia('Elige el día de cada franja del horario.');
    }
    if (!HORA_RE.test(horaInicio) || !HORA_RE.test(horaFin)) {
      throw new ErrorAcademia('Escribe la hora de inicio y fin (HH:MM).');
    }
    if (horaFin <= horaInicio) {
      throw new ErrorAcademia(
        `El ${DIAS[dia]} la hora de fin debe ser después de la de inicio.`
      );
    }
    franjas.push({ dia, horaInicio, horaFin });
  }
  return franjas;
}

export async function horariosDeGrupos(grupoIds: number[]) {
  if (!grupoIds.length) return [];
  return (
    db
      .select({
        grupoId: academyGrupoHorarios.grupoId,
        dia: academyGrupoHorarios.dia,
        horaInicio: academyGrupoHorarios.horaInicio,
        horaFin: academyGrupoHorarios.horaFin,
      })
      .from(academyGrupoHorarios)
      .where(inArray(academyGrupoHorarios.grupoId, grupoIds))
      // SQL pendiente: sin horarios.
      .catch(() => [])
  );
}

const cruzanFechas = (
  a: { fechaInicio: string | null; fechaFin: string | null },
  b: { fechaInicio: string | null; fechaFin: string | null }
) =>
  (a.fechaInicio ?? '0000') <= (b.fechaFin ?? '9999') &&
  (b.fechaInicio ?? '0000') <= (a.fechaFin ?? '9999');

const normalizarLugar = (l: string | null) =>
  (l ?? '').trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * Lanza un error con el primer choque: mismo educador o mismo salón, el
 * mismo día, con horas que se cruzan y fechas que se cruzan.
 */
export async function verificarChoques(
  academyId: number,
  grupoId: number | null,
  datos: {
    educadorId: string | null;
    lugar: string | null;
    modalidad: string | null;
    fechaInicio: string | null;
    fechaFin: string | null;
    franjas: Franja[];
  }
) {
  if (!datos.franjas.length) return;
  const lugar =
    datos.modalidad === 'virtual' ? '' : normalizarLugar(datos.lugar);
  if (!datos.educadorId && !lugar) return;
  const otros = await db
    .select({
      id: academyGrupos.id,
      nombre: academyGrupos.nombre,
      educadorId: academyGrupos.educadorId,
      lugar: academyGrupos.lugar,
      modalidad: academyGrupos.modalidad,
      fechaInicio: academyGrupos.fechaInicio,
      fechaFin: academyGrupos.fechaFin,
    })
    .from(academyGrupos)
    .where(
      and(
        eq(academyGrupos.academyId, academyId),
        grupoId ? ne(academyGrupos.id, grupoId) : undefined
      )
    );
  const candidatos = otros.filter(
    (o) =>
      cruzanFechas(o, datos) &&
      ((datos.educadorId && o.educadorId === datos.educadorId) ||
        (lugar &&
          o.modalidad !== 'virtual' &&
          normalizarLugar(o.lugar) === lugar))
  );
  if (!candidatos.length) return;
  const horarios = await horariosDeGrupos(candidatos.map((c) => c.id));
  for (const f of datos.franjas) {
    for (const h of horarios) {
      if (
        h.dia !== f.dia ||
        !(f.horaInicio < h.horaFin && h.horaInicio < f.horaFin)
      ) {
        continue;
      }
      const otro = candidatos.find((c) => c.id === h.grupoId)!;
      const porEducador =
        !!datos.educadorId && otro.educadorId === datos.educadorId;
      let quien = 'El salón';
      if (porEducador) {
        const [e] = await db
          .select({ name: academyUsers.name })
          .from(academyUsers)
          .where(
            and(
              eq(academyUsers.academyId, academyId),
              eq(academyUsers.userId, datos.educadorId!)
            )
          )
          .limit(1);
        quien = `El educador ${e?.name ?? ''}`.trim();
      } else {
        quien = `El salón «${otro.lugar}»`;
      }
      throw new ErrorAcademia(
        `Choque de horario: ${quien} ya tiene el grupo «${otro.nombre}» los ${DIAS[h.dia]} de ${h.horaInicio} a ${h.horaFin}.`,
        409
      );
    }
  }
}

export async function guardarFranjas(grupoId: number, franjas: Franja[]) {
  const borrar = db
    .delete(academyGrupoHorarios)
    .where(eq(academyGrupoHorarios.grupoId, grupoId));
  if (!franjas.length) {
    await borrar.catch(() => undefined);
    return;
  }
  await borrar;
  await db
    .insert(academyGrupoHorarios)
    .values(franjas.map((f) => ({ grupoId, ...f })));
}
