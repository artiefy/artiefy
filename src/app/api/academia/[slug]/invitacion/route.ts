/**
 * POST /api/academia/[slug]/invitacion  (público, con el token)
 * { token } acepta la invitación (2.4): crea o vincula la cuenta, le envía
 * sus credenciales y el enlace deja de servir.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { academiaPorSlug } from '~/server/academy/academias';
import { respuestaDeError } from '~/server/academy/autorizacion';
import { aceptarInvitacion } from '~/server/academy/invitaciones';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const academia = await academiaPorSlug((await params).slug);
    if (!academia) {
      return NextResponse.json(
        { error: 'Academia no encontrada' },
        { status: 404 }
      );
    }
    const body = (await request.json().catch(() => ({}))) as {
      token?: unknown;
    };
    const token = typeof body.token === 'string' ? body.token : '';
    const r = await aceptarInvitacion(academia, token);
    return NextResponse.json({ ok: true, ...r });
  } catch (error) {
    return respuestaDeError(error, 'invitación: aceptar');
  }
}
