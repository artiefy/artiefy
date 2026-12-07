/**
 * GET /api/academia/[slug]/estudiantes/reporte-academico  (super-admin)
 * Reporte académico (8.3): estudiantes en riesgo, rendimiento por curso y
 * educador, y deserción por periodo.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { reporteAcademico } from '~/server/academy/reporte-academico';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await reporteAcademico(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: reporte académico');
  }
}
