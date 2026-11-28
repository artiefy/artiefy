/**
 * GET /api/academia/[slug]/estudiantes/cartera?userId=  (super-admin)
 * Cartera del estudiante: valor del programa, cuotas y pagos registrados.
 * Los pagos se registran con POST /finanzas y el valor del programa y las
 * cuotas con PATCH /estudiantes (valor_programa, numero_cuotas, cartera).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante } from '~/server/academy/cartera';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const userId = request.nextUrl.searchParams.get('userId') ?? '';
    if (!userId) throw new ErrorAcademia('Datos inválidos.');
    return NextResponse.json(await carteraEstudiante(academia.id, userId));
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: cartera');
  }
}
