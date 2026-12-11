/**
 * PATCH /api/academia/[slug]/finanzas/facturas/[id]  (super-admin)
 * { estado: 'emitida' | 'error' | 'pendiente', numero?, error? } (6.6).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { actualizarFactura } from '~/server/academy/facturas';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await actualizarFactura(academia.id, Number(id), cuenta.userId, body)
    );
  } catch (error) {
    return respuestaDeError(error, 'facturas: actualizar');
  }
}
