/**
 * POST /api/academia/[slug]/usuarios/invitar  (super-admin de esa academia)
 * { email, nombre, rol } envía una invitación con enlace de un solo uso que
 * vence a las 72 horas (2.4).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { invitarUsuario } from '~/server/academy/invitaciones';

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
    const r = await invitarUsuario(academia, cuenta.userId, body);
    return NextResponse.json({ ok: true, ...r }, { status: 201 });
  } catch (error) {
    return respuestaDeError(error, 'usuarios: invitar');
  }
}
