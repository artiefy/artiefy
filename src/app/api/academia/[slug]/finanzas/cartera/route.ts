/**
 * GET /api/academia/[slug]/finanzas/cartera  (super-admin de la academia)
 * Reporte de cartera: una fila por estudiante con plan de pagos.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { reporteCartera } from '~/server/academy/reporte-cartera';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json({ filas: await reporteCartera(academia.id) });
  } catch (error) {
    return respuestaDeError(error, 'finanzas: reporte de cartera');
  }
}
