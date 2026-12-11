/**
 * /api/academia/[slug]/recordatorios-whatsapp  (super-admin de esa academia)
 *
 * GET — configuración del canal WhatsApp de los recordatorios de cobro (5.3).
 * PUT — { activo, plantilla, idioma } la guarda.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  guardarWhatsapp,
  obtenerWhatsapp,
} from '~/server/academy/recordatorios-whatsapp';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await obtenerWhatsapp(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'recordatorios whatsapp: leer');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await guardarWhatsapp(academia.id, cuenta.userId, body)
    );
  } catch (error) {
    return respuestaDeError(error, 'recordatorios whatsapp: guardar');
  }
}
