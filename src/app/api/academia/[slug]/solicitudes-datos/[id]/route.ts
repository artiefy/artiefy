/**
 * PATCH /api/academia/[slug]/solicitudes-datos/[id]  (super-admin)
 * { respuesta } responde la solicitud: se envía por correo al titular y
 * queda registrada (7.3).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { responderSolicitud } from '~/server/academy/solicitudes-datos';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as {
      respuesta?: unknown;
    };
    await responderSolicitud(
      academia,
      Number(id),
      cuenta.userId,
      body.respuesta
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'solicitudes de datos: responder');
  }
}
