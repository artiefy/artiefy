/**
 * /api/academia/[slug]/seguridad  (super-admin de esa academia)
 *
 * GET — segundo factor obligatorio y cierre por inactividad (2.7), y si la
 *       sesión actual ya tiene segundo factor.
 * PUT — { exigirSegundoFactor, inactividadMinutos } guarda.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  guardarSeguridad,
  obtenerSeguridad,
  tieneSegundoFactor,
} from '~/server/academy/seguridad';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const [seguridad, segundoFactor] = await Promise.all([
      obtenerSeguridad(academia.id),
      tieneSegundoFactor(),
    ]);
    return NextResponse.json({ seguridad, segundoFactor });
  } catch (error) {
    return respuestaDeError(error, 'seguridad: leer');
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
    const seguridad = await guardarSeguridad(academia.id, cuenta.userId, body);
    return NextResponse.json({
      seguridad,
      segundoFactor: await tieneSegundoFactor(),
    });
  } catch (error) {
    return respuestaDeError(error, 'seguridad: guardar');
  }
}
