/**
 * POST /api/academia/[slug]/aula/autorizacion  (estudiante)
 * Registra que el estudiante acepta la versión vigente de la política de
 * tratamiento de datos de la academia (7.2).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { aceptarPolitica } from '~/server/academy/autorizaciones';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    // Sin cuentaDelAula: aceptar la política debe poderse aun en mora.
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'estudiante',
    ]);
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    const version = await aceptarPolitica(
      academia.id,
      cuenta.userId,
      cuenta.name ?? cuenta.email,
      ip
    );
    return NextResponse.json({ ok: true, version });
  } catch (error) {
    return respuestaDeError(error, 'aula: aceptar política');
  }
}
