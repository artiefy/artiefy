/**
 * /api/academia/[slug]/finanzas/[id]  (super-admin de esa academia)
 *
 * PATCH  — { estado } cambia el estado del pago.
 * DELETE — elimina el registro.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { fechaDePago, verificarCaja } from '~/server/academy/caja';
import { registrarLog } from '~/server/academy/logs';
import { cambiarEstadoPago, eliminarPago } from '~/server/academy/pagos';
import { emitirRecibo } from '~/server/academy/recibos';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as {
      estado?: unknown;
      notaCaja?: unknown;
    };
    await verificarCaja(
      academia.id,
      [(await fechaDePago(academia.id, Number(id))) ?? ''],
      cuenta.userId,
      body.notaCaja,
      `Pago #${id} → ${String(body.estado)}`
    );
    const detalle = await cambiarEstadoPago(
      academia.id,
      Number(id),
      body.estado
    );
    await registrarLog(academia.id, 'Pago actualizado', detalle);
    if (body.estado === 'pagado') await emitirRecibo(academia.id, Number(id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'finanzas: estado');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as {
      notaCaja?: unknown;
    };
    await verificarCaja(
      academia.id,
      [(await fechaDePago(academia.id, Number(id))) ?? ''],
      cuenta.userId,
      body.notaCaja,
      `Pago #${id} eliminado`
    );
    const concepto = await eliminarPago(academia.id, Number(id));
    await registrarLog(academia.id, 'Pago eliminado', concepto);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'finanzas: eliminar');
  }
}
