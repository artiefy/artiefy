/**
 * GET /api/academia/[slug]/finanzas/cartera  (super-admin de la academia)
 * Reporte de cartera: una fila por estudiante con plan de pagos y el
 * registro del recálculo diario de la mora (5.2).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { corridasMora } from '~/server/academy/mora-diaria';
import { reporteCartera } from '~/server/academy/reporte-cartera';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const [filas, corridas] = await Promise.all([
      reporteCartera(academia.id),
      corridasMora(academia.id),
    ]);
    return NextResponse.json({ filas, corridas });
  } catch (error) {
    return respuestaDeError(error, 'finanzas: reporte de cartera');
  }
}
