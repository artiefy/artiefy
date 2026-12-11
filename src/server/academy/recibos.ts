import { and, desc, eq, max } from 'drizzle-orm';
import { jsPDF } from 'jspdf';

import { calcularCartera } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import { academyPagos, academyRecibos } from '~/server/db/schema';

import { type Academia, academiaPorId, ErrorAcademia } from './academias';
import { carteraEstudiante } from './cartera';
import { transporteDe } from './correo';
import { encolarFactura } from './facturas';

import 'server-only';

// Recibos de pago (requisito 6.5). Cada pago registrado como pagado genera
// un recibo con consecutivo propio de la academia, la cuota a la que se
// aplicó, el medio de pago y el saldo que quedó, y se envía en PDF por
// correo al pagador.

export type Recibo = typeof academyRecibos.$inferSelect;

const cop = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;
const fechaLarga = (f: string) =>
  new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });

export function pdfRecibo(
  academia: Pick<Academia, 'nombre'>,
  recibo: Recibo,
  estudiante: { nombre: string; documento: string | null; email: string }
): ArrayBuffer {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const ancho = doc.internal.pageSize.getWidth();
  const m = 18;
  let y = m;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(academia.nombre, m, y);
  doc.setFontSize(12);
  doc.text(`Recibo de pago N.º ${recibo.consecutivo}`, ancho - m, y, {
    align: 'right',
  });
  y += 4;
  doc.setDrawColor(180);
  doc.line(m, y, ancho - m, y);
  y += 9;
  const fila = (etiqueta: string, valor: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(etiqueta, m, y);
    doc.setFont('helvetica', 'normal');
    doc.text(valor, m + 55, y);
    y += 7;
  };
  fila('Fecha del pago', fechaLarga(recibo.fecha));
  fila('Recibido de', estudiante.nombre);
  if (estudiante.documento) fila('Documento', estudiante.documento);
  fila('Correo', estudiante.email);
  fila('Concepto', recibo.concepto);
  fila('Cuota aplicada', recibo.concepto);
  fila('Medio de pago', recibo.metodo ?? 'No indicado');
  y += 2;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('Valor recibido', m, y);
  doc.text(cop(recibo.monto), ancho - m, y, { align: 'right' });
  y += 8;
  doc.setFontSize(11);
  doc.text('Saldo restante del plan', m, y);
  doc.text(cop(recibo.saldoRestante), ancho - m, y, { align: 'right' });
  y += 12;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120);
  doc.text(
    `Emitido el ${recibo.createdAt.toLocaleString('es-CO', { timeZone: 'America/Bogota' })}. Este recibo no es factura electrónica.`,
    m,
    y
  );
  return doc.output('arraybuffer');
}

/**
 * Emite el recibo del pago (una sola vez por pago) y lo envía por correo.
 * Nunca tumba el registro del pago: si algo falla, solo se reporta.
 */
export async function emitirRecibo(academyId: number, pagoId: number) {
  try {
    const [pago] = await db
      .select()
      .from(academyPagos)
      .where(
        and(eq(academyPagos.id, pagoId), eq(academyPagos.academyId, academyId))
      )
      .limit(1);
    if (pago?.estado !== 'pagado') return null;
    const [ya] = await db
      .select({ id: academyRecibos.id })
      .from(academyRecibos)
      .where(eq(academyRecibos.pagoId, pagoId))
      .limit(1);
    if (ya) return null;

    const cartera = await carteraEstudiante(academyId, pago.userId);
    const resumen = calcularCartera({
      valorPrograma: cartera.valorNeto,
      numeroCuotas: cartera.numeroCuotas,
      fechaInicio: cartera.estudiante.fechaInicio,
      programadas: cartera.programadas,
      pagos: cartera.pagos,
      fechaRetiro: cartera.retiro?.fecha,
      plan: cartera.plan,
      acuerdo: cartera.acuerdo,
    });

    // Consecutivo: el siguiente de la academia; si dos pagos llegan a la
    // vez, la restricción única obliga a reintentar con el siguiente.
    let recibo: Recibo | undefined;
    for (let intento = 0; intento < 5 && !recibo; intento++) {
      const [{ ultimo } = { ultimo: 0 }] = await db
        .select({ ultimo: max(academyRecibos.consecutivo) })
        .from(academyRecibos)
        .where(eq(academyRecibos.academyId, academyId));
      [recibo] = await db
        .insert(academyRecibos)
        .values({
          academyId,
          consecutivo: (ultimo ?? 0) + 1,
          pagoId,
          userId: pago.userId,
          concepto: pago.concepto,
          monto: pago.monto,
          fecha: pago.fecha,
          metodo: pago.metodo,
          saldoRestante: resumen.saldo,
        })
        .onConflictDoNothing()
        .returning();
    }
    if (!recibo) return null;

    // Factura electrónica (6.6): el pago queda en la cola de facturación.
    await encolarFactura(academyId, pagoId);

    const academia = await academiaPorId(academyId);
    const destinos = [cartera.estudiante.email].filter(Boolean);
    if (academia && destinos.length) {
      const pdf = pdfRecibo(academia, recibo, cartera.estudiante);
      const correo = await transporteDe(academia);
      await correo.transporte.sendMail({
        from: correo.from,
        replyTo: correo.replyTo,
        to: destinos.join(', '),
        subject: `${academia.nombre}: recibo de pago N.º ${recibo.consecutivo}`,
        text: `Hola, ${cartera.estudiante.nombre}:\n\nAdjuntamos el recibo de tu pago de ${cop(recibo.monto)} (${recibo.concepto}). Saldo restante: ${cop(recibo.saldoRestante)}.\n\n${academia.nombre}`,
        attachments: [
          {
            filename: `recibo-${recibo.consecutivo}.pdf`,
            content: Buffer.from(pdf),
            contentType: 'application/pdf',
          },
        ],
      });
      await db
        .update(academyRecibos)
        .set({ enviadoA: destinos.join(', '), enviadoAt: new Date() })
        .where(eq(academyRecibos.id, recibo.id));
    }
    return recibo;
  } catch (error) {
    console.error('[RECIBOS] no se pudo emitir el recibo', pagoId, error);
    return null;
  }
}

export async function recibosDe(academyId: number, userId: string) {
  return db
    .select({
      id: academyRecibos.id,
      consecutivo: academyRecibos.consecutivo,
      pagoId: academyRecibos.pagoId,
      concepto: academyRecibos.concepto,
      monto: academyRecibos.monto,
      fecha: academyRecibos.fecha,
      metodo: academyRecibos.metodo,
      saldoRestante: academyRecibos.saldoRestante,
    })
    .from(academyRecibos)
    .where(
      and(
        eq(academyRecibos.academyId, academyId),
        eq(academyRecibos.userId, userId)
      )
    )
    .orderBy(desc(academyRecibos.consecutivo))
    .catch(() => []);
}

export async function reciboParaDescargar(
  academyId: number,
  id: number,
  userId: string | null
) {
  const [r] = await db
    .select()
    .from(academyRecibos)
    .where(
      and(eq(academyRecibos.id, id), eq(academyRecibos.academyId, academyId))
    )
    .limit(1);
  if (!r || (userId && r.userId !== userId)) {
    throw new ErrorAcademia('Recibo no encontrado', 404);
  }
  return r;
}
