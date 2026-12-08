import { desc, eq, lte } from 'drizzle-orm';

import { hoyBogota, type ReglaRecargo } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import {
  ACADEMY_RECARGO_TIPOS,
  academyCobro,
  academyTasaUsura,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { guardarDato } from './estudiantes';
import { registrarLog } from './logs';

import 'server-only';

// Cobros de una academia: recargo por mora con tope en la tasa de usura
// (4.7) y retiros con devolución (4.9). La tasa de usura la carga cada mes
// el super-admin de Artiefy; ninguna academia puede configurar un interés de
// mora por encima de la vigente.

export interface CobroAcademia {
  recargoTipo: (typeof ACADEMY_RECARGO_TIPOS)[number];
  recargoValor: number;
  interesMoraEa: number;
  devolucionPorcentaje: number;
  // false: falta el SQL (no se puede guardar).
  disponible: boolean;
}

const POR_DEFECTO: CobroAcademia = {
  recargoTipo: 'ninguno',
  recargoValor: 0,
  interesMoraEa: 0,
  devolucionPorcentaje: 0,
  disponible: false,
};

export async function obtenerCobro(academyId: number): Promise<CobroAcademia> {
  try {
    const [fila] = await db
      .select()
      .from(academyCobro)
      .where(eq(academyCobro.academyId, academyId))
      .limit(1);
    if (!fila) return { ...POR_DEFECTO, disponible: true };
    return {
      recargoTipo: fila.recargoTipo,
      recargoValor: fila.recargoValor,
      interesMoraEa: fila.interesMoraEa,
      devolucionPorcentaje: fila.devolucionPorcentaje,
      disponible: true,
    };
  } catch {
    return POR_DEFECTO;
  }
}

/** Regla de recargo para calcular la cartera (null si no hay recargo). */
export async function reglaRecargo(
  academyId: number
): Promise<ReglaRecargo | null> {
  const c = await obtenerCobro(academyId);
  if (c.recargoTipo === 'ninguno') return null;
  return {
    tipo: c.recargoTipo,
    valor: c.recargoValor,
    tasaEa: c.interesMoraEa,
  };
}

// ------------------------------------------------------- Usura ---

export async function tasaUsuraVigente(
  fecha = hoyBogota()
): Promise<{ vigenteDesde: string; tasaEa: number } | null> {
  const [fila] = await db
    .select({
      vigenteDesde: academyTasaUsura.vigenteDesde,
      tasaEa: academyTasaUsura.tasaEa,
    })
    .from(academyTasaUsura)
    .where(lte(academyTasaUsura.vigenteDesde, fecha))
    .orderBy(desc(academyTasaUsura.vigenteDesde))
    .limit(1)
    .catch(() => []);
  return fila ?? null;
}

export async function listarUsura() {
  return db
    .select()
    .from(academyTasaUsura)
    .orderBy(desc(academyTasaUsura.vigenteDesde))
    .limit(36);
}

/** Super-admin de Artiefy: carga la tasa de usura de un mes. */
export async function registrarUsura(
  actor: string,
  body: Record<string, unknown>
) {
  const mes = typeof body.mes === 'string' ? body.mes : '';
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) {
    throw new ErrorAcademia('Elige el mes (AAAA-MM).');
  }
  const tasa = Number(body.tasaEa);
  if (!Number.isFinite(tasa) || tasa <= 0 || tasa > 200) {
    throw new ErrorAcademia(
      'Escribe la tasa efectiva anual en porcentaje (p. ej. 26.76).'
    );
  }
  const vigenteDesde = `${mes}-01`;
  const tasaEa = Math.round(tasa * 100) / 100;
  await db
    .insert(academyTasaUsura)
    .values({ vigenteDesde, tasaEa, creadoPor: actor })
    .onConflictDoUpdate({
      target: academyTasaUsura.vigenteDesde,
      set: { tasaEa, creadoPor: actor, createdAt: new Date() },
    });
  return { vigenteDesde, tasaEa };
}

// --------------------------------------------- Configuración (4.7) ---

export async function guardarCobro(
  academyId: number,
  actor: string,
  body: Record<string, unknown>
) {
  const actual = await obtenerCobro(academyId);
  if (!actual.disponible) {
    throw new ErrorAcademia(
      'Falta ejecutar scripts/academy_cobro.sql para guardar.',
      503
    );
  }
  const recargoTipo =
    ACADEMY_RECARGO_TIPOS.find((t) => t === body.recargoTipo) ?? 'ninguno';
  const recargoValor = recargoTipo === 'fijo' ? Number(body.recargoValor) : 0;
  if (
    recargoTipo === 'fijo' &&
    (!Number.isInteger(recargoValor) || recargoValor <= 0)
  ) {
    throw new ErrorAcademia('Escribe el valor del recargo por cuota vencida.');
  }
  const interesMoraEa =
    recargoTipo === 'interes'
      ? Math.round(Number(body.interesMoraEa) * 100) / 100
      : 0;
  if (recargoTipo === 'interes') {
    if (!Number.isFinite(interesMoraEa) || interesMoraEa <= 0) {
      throw new ErrorAcademia('Escribe la tasa de interés de mora.');
    }
    const usura = await tasaUsuraVigente();
    if (!usura) {
      throw new ErrorAcademia(
        'Todavía no hay una tasa de usura cargada: no se puede configurar interés de mora.'
      );
    }
    if (interesMoraEa > usura.tasaEa) {
      throw new ErrorAcademia(
        `La tasa de ${interesMoraEa} % E.A. supera la tasa de usura vigente (${usura.tasaEa} % E.A.).`
      );
    }
  }
  const devolucionPorcentaje = Number(body.devolucionPorcentaje ?? 0);
  if (
    !Number.isInteger(devolucionPorcentaje) ||
    devolucionPorcentaje < 0 ||
    devolucionPorcentaje > 100
  ) {
    throw new ErrorAcademia('El % de devolución va de 0 a 100.');
  }

  const fila = {
    recargoTipo,
    recargoValor,
    interesMoraEa,
    devolucionPorcentaje,
    updatedAt: new Date(),
    updatedBy: actor,
  };
  await db
    .insert(academyCobro)
    .values({ academyId, ...fila })
    .onConflictDoUpdate({ target: academyCobro.academyId, set: fila });

  const texto = (c: Omit<CobroAcademia, 'disponible'>) =>
    `${c.recargoTipo === 'fijo' ? `fijo $${c.recargoValor}` : c.recargoTipo === 'interes' ? `${c.interesMoraEa} % E.A.` : 'sin recargo'}, devolución ${c.devolucionPorcentaje} %`;
  await registrarLog(
    academyId,
    'Cobros y mora',
    `${texto(actual)} → ${texto(fila)}`
  );
  return obtenerCobro(academyId);
}

/**
 * Regla de recargo para calcular. Si la usura bajó después de configurar el
 * interés de mora, se usa la usura vigente (nunca se cobra por encima).
 */
export async function reglaRecargoConTope(
  academyId: number
): Promise<ReglaRecargo | null> {
  const regla = await reglaRecargo(academyId);
  if (regla?.tipo !== 'interes') return regla;
  const usura = await tasaUsuraVigente();
  return usura
    ? { ...regla, tasaEa: Math.min(regla.tasaEa, usura.tasaEa) }
    : regla;
}

// ---------------------------------------------------- Retiro (4.9) ---

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Retira al estudiante: desde la fecha de retiro las cuotas posteriores se
 * anulan (salen del estado de cuenta y de la cartera). Queda en sus datos
 * (estado "Retirado", fecha y motivo). `fecha` vacía deshace el retiro.
 */
export async function retirarEstudiante(
  academyId: number,
  userId: string,
  fecha: unknown,
  motivo: unknown,
  actual: { estado: string | null; estadoAnterior: string | null }
) {
  if (fecha === '' || fecha == null) {
    // Deshacer: vuelve al estado que tenía antes del retiro.
    await guardarDato(academyId, [userId], 'retiro_fecha', '');
    await guardarDato(academyId, [userId], 'retiro_motivo', '');
    await guardarDato(
      academyId,
      [userId],
      'estado',
      actual.estadoAnterior ?? 'Estudiante'
    );
    await guardarDato(academyId, [userId], 'retiro_estado_anterior', '');
    return null;
  }
  if (typeof fecha !== 'string' || !FECHA_RE.test(fecha)) {
    throw new ErrorAcademia('Elige la fecha de retiro.');
  }
  const texto = typeof motivo === 'string' ? motivo.trim() : '';
  if (texto.length < 3)
    throw new ErrorAcademia('Escribe el motivo del retiro.');
  if (actual.estado !== 'Retirado') {
    await guardarDato(
      academyId,
      [userId],
      'retiro_estado_anterior',
      actual.estado ?? ''
    );
  }
  await guardarDato(academyId, [userId], 'retiro_fecha', fecha);
  await guardarDato(academyId, [userId], 'retiro_motivo', texto);
  await guardarDato(academyId, [userId], 'estado', 'Retirado');
  return fecha;
}
