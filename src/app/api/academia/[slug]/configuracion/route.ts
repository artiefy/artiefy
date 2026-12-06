/**
 * /api/academia/[slug]/configuracion  (super-admin de la academia)
 * GET — configuración institucional (o los valores por defecto).
 * PUT — la guarda; cada cambio queda en el registro con antes → después.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  guardarConfiguracion,
  obtenerConfiguracion,
} from '~/server/academy/configuracion';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await obtenerConfiguracion(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'academia: configuración');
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
      await guardarConfiguracion(academia.id, cuenta.email, body)
    );
  } catch (error) {
    return respuestaDeError(error, 'academia: guardar configuración');
  }
}
