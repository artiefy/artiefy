import { and, asc, desc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  ACADEMY_CONCEPTO_TIPOS,
  academyConceptosCobro,
  academyFacturas,
  academyPagos,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Cola de facturación electrónica (6.6). Cada pago aprobado deja su factura
// por emitir con el tratamiento de IVA de su concepto de cobro (4.1): los
// servicios educativos van excluidos y conceptos como materiales pueden ir
// gravados. La emisión la hace el proveedor que elija cada institución:
// Finanzas exporta la cola y marca cada factura como emitida (con su número)
// o con error (con el motivo, que queda visible hasta corregirlo).

type Tipo = (typeof ACADEMY_CONCEPTO_TIPOS)[number];

const sinTildes = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** Tipo de concepto de cobro de un pago, por su nombre ("Cuota 3" → mensualidad). */
export function tipoDeConcepto(concepto: string): Tipo {
  const c = sinTildes(concepto);
  if (/^cuota\b|mensualidad|acuerdo/.test(c)) return 'mensualidad';
  for (const t of ACADEMY_CONCEPTO_TIPOS) {
    if (c.includes(t)) return t;
  }
  if (c.includes('mora')) return 'recargo';
  return 'mensualidad';
}

/** Base e IVA de un total que ya incluye el IVA (precio final al estudiante). */
export function desglosarIva(total: number, porcentaje: number) {
  if (porcentaje <= 0) return { base: total, iva: 0 };
  const base = Math.round(total / (1 + porcentaje / 100));
  return { base, iva: total - base };
}

/**
 * Deja en la cola la factura de un pago aprobado (una sola vez por pago).
 * Nunca falla hacia afuera: sin el SQL o ante un error, solo lo reporta.
 */
export async function encolarFactura(academyId: number, pagoId: number) {
  try {
    const [pago] = await db
      .select()
      .from(academyPagos)
      .where(
        and(eq(academyPagos.id, pagoId), eq(academyPagos.academyId, academyId))
      )
      .limit(1);
    if (pago?.estado !== 'pagado') return;

    const tipo = tipoDeConcepto(pago.concepto);
    const [concepto] = await db
      .select({
        iva: academyConceptosCobro.iva,
        ivaPorcentaje: academyConceptosCobro.ivaPorcentaje,
      })
      .from(academyConceptosCobro)
      .where(
        and(
          eq(academyConceptosCobro.academyId, academyId),
          eq(academyConceptosCobro.tipo, tipo)
        )
      )
      .orderBy(asc(academyConceptosCobro.id))
      .limit(1)
      .catch(() => []);
    const tratamiento = concepto?.iva ?? 'excluido';
    const porcentaje =
      tratamiento === 'gravado' ? (concepto?.ivaPorcentaje ?? 0) : 0;
    const { base, iva } = desglosarIva(pago.monto, porcentaje);

    await db
      .insert(academyFacturas)
      .values({
        academyId,
        pagoId,
        userId: pago.userId,
        concepto: pago.concepto,
        tratamientoIva: tratamiento,
        ivaPorcentaje: porcentaje,
        base,
        iva,
        total: pago.monto,
      })
      .onConflictDoNothing();
  } catch (error) {
    console.error('[FACTURAS] no se pudo encolar la factura', pagoId, error);
  }
}

export async function listarFacturas(academyId: number) {
  try {
    const filas = await db
      .select({
        id: academyFacturas.id,
        pagoId: academyFacturas.pagoId,
        estudiante: academyUsers.name,
        email: academyUsers.email,
        concepto: academyFacturas.concepto,
        tratamientoIva: academyFacturas.tratamientoIva,
        ivaPorcentaje: academyFacturas.ivaPorcentaje,
        base: academyFacturas.base,
        iva: academyFacturas.iva,
        total: academyFacturas.total,
        estado: academyFacturas.estado,
        numero: academyFacturas.numero,
        error: academyFacturas.error,
        fechaPago: academyPagos.fecha,
        createdAt: academyFacturas.createdAt,
      })
      .from(academyFacturas)
      .innerJoin(academyPagos, eq(academyPagos.id, academyFacturas.pagoId))
      .leftJoin(
        academyUsers,
        and(
          eq(academyUsers.academyId, academyFacturas.academyId),
          eq(academyUsers.userId, academyFacturas.userId)
        )
      )
      .where(eq(academyFacturas.academyId, academyId))
      .orderBy(desc(academyFacturas.createdAt));
    return { disponible: true, facturas: filas };
  } catch {
    return { disponible: false, facturas: [] };
  }
}

/** Marca una factura como emitida (con su número), con error o pendiente. */
export async function actualizarFactura(
  academyId: number,
  id: number,
  userId: string,
  body: Record<string, unknown>
) {
  const estado =
    body.estado === 'emitida' || body.estado === 'error'
      ? body.estado
      : 'pendiente';
  const numero =
    typeof body.numero === 'string' ? body.numero.trim().slice(0, 60) : '';
  const error =
    typeof body.error === 'string' ? body.error.trim().slice(0, 500) : '';
  if (estado === 'emitida' && !numero) {
    throw new ErrorAcademia('Escribe el número de la factura emitida.');
  }
  if (estado === 'error' && !error) {
    throw new ErrorAcademia('Escribe el error que devolvió el proveedor.');
  }
  const [f] = await db
    .update(academyFacturas)
    .set({
      estado,
      numero: estado === 'emitida' ? numero : null,
      error: estado === 'error' ? error : null,
      actualizadoPor: userId,
      updatedAt: new Date(),
    })
    .where(
      and(eq(academyFacturas.id, id), eq(academyFacturas.academyId, academyId))
    )
    .returning({ id: academyFacturas.id, concepto: academyFacturas.concepto });
  if (!f) throw new ErrorAcademia('Factura no encontrada', 404);
  await registrarLog(
    academyId,
    'Factura electrónica',
    estado === 'emitida'
      ? `Factura ${numero} emitida (${f.concepto}, pago #${id})`
      : estado === 'error'
        ? `Error al facturar ${f.concepto}: ${error}`
        : `Factura de ${f.concepto} vuelve a pendiente`
  );
  return { ok: true };
}
