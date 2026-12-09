/**
 * GET /api/academia/[slug]/finanzas/pagos-en-linea  (super-admin)
 * Transacciones de PayU y diferencias de conciliación (6.4).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { transaccionesYConciliacion } from '~/server/academy/payu';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await transaccionesYConciliacion(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'pagos en línea: listar');
  }
}
