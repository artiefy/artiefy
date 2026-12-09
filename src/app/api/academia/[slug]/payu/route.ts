/**
 * /api/academia/[slug]/payu  (super-admin de esa academia)
 *
 * GET — configuración de PayU de la academia (sin la API key).
 * PUT — { merchantId, accountId, apiKey?, modo, activo } guarda; la API key
 *       se cifra y nunca se devuelve (6.1).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { guardarPayu, obtenerPayu } from '~/server/academy/payu';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await obtenerPayu(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'payu: leer');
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
      await guardarPayu(academia.id, cuenta.userId, body)
    );
  } catch (error) {
    return respuestaDeError(error, 'payu: guardar');
  }
}
