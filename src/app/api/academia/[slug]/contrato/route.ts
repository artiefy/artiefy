/**
 * POST /api/academia/[slug]/contrato  (super-admin de esa academia)
 * { nombre, documento, cargo? } acepta los términos de servicio y el acuerdo
 * de tratamiento de datos con Artiefy (7.4).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { aceptarContrato } from '~/server/academy/contrato';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    await aceptarContrato(academia, cuenta.userId, {
      nombre: body.nombre,
      documento: body.documento,
      cargo: body.cargo,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'contrato: aceptar');
  }
}
