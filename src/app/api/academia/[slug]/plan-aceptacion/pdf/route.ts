/**
 * GET /api/academia/[slug]/plan-aceptacion/pdf?userId=
 * PDF del último plan de pago aceptado (4.3). El super-admin de la academia
 * descarga el de cualquier estudiante; el estudiante, solo el suyo.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante } from '~/server/academy/cartera';
import { ultimaAceptacion } from '~/server/academy/plan-aceptacion';
import { pdfAcuerdoPlan } from '~/server/academy/plan-aceptacion-pdf';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
      'estudiante',
    ]);
    const pedido = request.nextUrl.searchParams.get('userId') ?? '';
    const userId = cuenta.role === 'super-admin' ? pedido : cuenta.userId;
    if (!userId) throw new ErrorAcademia('Datos inválidos.');

    const [aceptacion, cartera] = await Promise.all([
      ultimaAceptacion(academia.id, userId),
      carteraEstudiante(academia.id, userId),
    ]);
    if (!aceptacion) {
      throw new ErrorAcademia(
        'Este estudiante aún no ha aceptado su plan.',
        404
      );
    }
    const pdf = pdfAcuerdoPlan({
      academia: academia.nombre,
      estudiante: {
        nombre: cartera.estudiante.nombre,
        email: cartera.estudiante.email,
        documento: cartera.estudiante.documento,
        programa: cartera.estudiante.programa,
      },
      aceptacion,
    });
    return new NextResponse(pdf, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="acuerdo-plan-${aceptacion.id}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return respuestaDeError(error, 'plan: pdf del acuerdo');
  }
}
