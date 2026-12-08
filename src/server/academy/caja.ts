import { and, desc, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyCierresCaja,
  academyPagos,
  academyRecibos,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { puedeAprobarDescuentos } from './descuentos';
import { registrarLog } from './logs';

import 'server-only';

// Caja y cierre diario (requisito 6.7). Finanzas ve el recaudo de un día por
// medio de pago, lo compara con los recibos emitidos ese día y cierra la
// caja. Un pago de un día cerrado solo se crea, cambia o anula con una nota
// y por una cuenta con permiso Finanzas, y queda en la auditoría.

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Error que pide nota: la UI la solicita y reintenta con `notaCaja`. */
export class CajaCerrada extends ErrorAcademia {
  constructor(fechas: string[]) {
    super(
      `La caja del ${fechas.join(', ')} ya está cerrada: escribe una nota para corregirla (requiere permiso Finanzas).`,
      409
    );
  }
}

export async function diasCerrados(
  academyId: number,
  fechas: string[]
): Promise<string[]> {
  const validas = [...new Set(fechas.filter((f) => FECHA_RE.test(f)))];
  if (!validas.length) return [];
  const filas = await db
    .select({ fecha: academyCierresCaja.fecha })
    .from(academyCierresCaja)
    .where(
      and(
        eq(academyCierresCaja.academyId, academyId),
        inArray(academyCierresCaja.fecha, validas)
      )
    )
    // SQL pendiente: ningún día está cerrado.
    .catch(() => []);
  return filas.map((f) => f.fecha);
}

/**
 * Antes de tocar pagos de esas fechas: si alguna tiene la caja cerrada,
 * exige nota y permiso Finanzas, y deja la corrección en la auditoría.
 */
export async function verificarCaja(
  academyId: number,
  fechas: string[],
  actor: string,
  nota: unknown,
  detalle: string
) {
  const cerrados = await diasCerrados(academyId, fechas);
  if (!cerrados.length) return;
  const texto = typeof nota === 'string' ? nota.trim() : '';
  if (texto.length < 5) throw new CajaCerrada(cerrados);
  if (!(await puedeAprobarDescuentos(academyId, actor))) {
    throw new ErrorAcademia(
      'Corregir un día con la caja cerrada requiere permiso Finanzas.',
      403
    );
  }
  await registrarLog(
    academyId,
    'Corrección en caja cerrada',
    `${cerrados.join(', ')} · ${detalle} · Nota: ${texto.slice(0, 300)}`
  );
}

/** Recaudo del día por medio de pago y recibos emitidos ese día. */
export async function cajaDelDia(academyId: number, fecha: string) {
  if (!FECHA_RE.test(fecha)) throw new ErrorAcademia('Fecha inválida.');
  const [pagos, recibos, cierre] = await Promise.all([
    db
      .select({
        id: academyPagos.id,
        monto: academyPagos.monto,
        metodo: academyPagos.metodo,
        concepto: academyPagos.concepto,
        userId: academyPagos.userId,
      })
      .from(academyPagos)
      .where(
        and(
          eq(academyPagos.academyId, academyId),
          eq(academyPagos.fecha, fecha),
          eq(academyPagos.estado, 'pagado')
        )
      ),
    db
      .select({ monto: academyRecibos.monto })
      .from(academyRecibos)
      .where(
        and(
          eq(academyRecibos.academyId, academyId),
          eq(academyRecibos.fecha, fecha)
        )
      )
      .catch(() => []),
    db
      .select()
      .from(academyCierresCaja)
      .where(
        and(
          eq(academyCierresCaja.academyId, academyId),
          eq(academyCierresCaja.fecha, fecha)
        )
      )
      .limit(1)
      .catch(() => []),
  ]);
  const porMetodo: Record<string, number> = {};
  for (const p of pagos) {
    const m = p.metodo?.trim() || 'Sin método';
    porMetodo[m] = (porMetodo[m] ?? 0) + p.monto;
  }
  const total = pagos.reduce((t, p) => t + p.monto, 0);
  const recibosTotal = recibos.reduce((t, r) => t + r.monto, 0);
  const c = cierre[0];
  return {
    fecha,
    total,
    porMetodo,
    pagos: pagos.length,
    recibos: recibos.length,
    recibosTotal,
    diferencia: total - recibosTotal,
    cierre: c
      ? {
          total: c.total,
          porMetodo: c.porMetodo,
          cerradoPor: c.cerradoPor,
          createdAt: c.createdAt.toISOString(),
        }
      : null,
  };
}

export async function cerrarCaja(
  academyId: number,
  fecha: string,
  actor: string
) {
  if (!(await puedeAprobarDescuentos(academyId, actor))) {
    throw new ErrorAcademia('Cerrar caja requiere permiso Finanzas.', 403);
  }
  const caja = await cajaDelDia(academyId, fecha);
  if (caja.cierre)
    throw new ErrorAcademia('La caja de ese día ya está cerrada.');
  await db.insert(academyCierresCaja).values({
    academyId,
    fecha,
    total: caja.total,
    porMetodo: caja.porMetodo,
    pagos: caja.pagos,
    recibosTotal: caja.recibosTotal,
    cerradoPor: actor,
  });
  await registrarLog(
    academyId,
    'Caja cerrada',
    `${fecha}: $${caja.total} en ${caja.pagos} pago(s); recibos $${caja.recibosTotal}`
  );
  return cajaDelDia(academyId, fecha);
}

export async function ultimosCierres(academyId: number) {
  return db
    .select({
      fecha: academyCierresCaja.fecha,
      total: academyCierresCaja.total,
      pagos: academyCierresCaja.pagos,
    })
    .from(academyCierresCaja)
    .where(eq(academyCierresCaja.academyId, academyId))
    .orderBy(desc(academyCierresCaja.fecha))
    .limit(15)
    .catch(() => []);
}

/** Fecha de un pago (para saber si su día tiene la caja cerrada). */
export async function fechaDePago(academyId: number, id: number) {
  const [p] = await db
    .select({ fecha: academyPagos.fecha })
    .from(academyPagos)
    .where(and(eq(academyPagos.id, id), eq(academyPagos.academyId, academyId)))
    .limit(1);
  return p?.fecha ?? null;
}

/** Fechas de los pagos vigentes de esos conceptos del estudiante. */
export async function fechasDeConceptos(
  academyId: number,
  userId: string,
  conceptos: string[]
) {
  if (!conceptos.length) return [];
  const filas = await db
    .select({ fecha: academyPagos.fecha, concepto: academyPagos.concepto })
    .from(academyPagos)
    .where(
      and(
        eq(academyPagos.academyId, academyId),
        eq(academyPagos.userId, userId)
      )
    );
  const set = new Set(conceptos.map((c) => c.toUpperCase()));
  return filas
    .filter((f) => set.has(f.concepto.toUpperCase()))
    .map((f) => f.fecha);
}
