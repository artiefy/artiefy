/**
 * PATCH /api/academia/[slug]/finanzas/descuentos/[id]  (super-admin)
 * { accion: 'aprobar' | 'rechazar' | 'anular', nota? }
 * Aprobar y rechazar exigen permiso Finanzas; anular, haberlo creado o
 * tener Finanzas. Solo los aprobados bajan el valor del plan (4.4).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { revisarDescuento } from '~/server/academy/descuentos';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as {
      accion?: unknown;
      nota?: unknown;
    };
    const r = await revisarDescuento(
      academia.id,
      Number(id),
      cuenta.userId,
      body.accion,
      body.nota
    );
    await registrarLog(
      academia.id,
      `Descuento ${r.estado}`,
      `#${id} · ${r.userId}`
    );
    return NextResponse.json({ ok: true, estado: r.estado });
  } catch (error) {
    return respuestaDeError(error, 'descuentos: revisar');
  }
}
