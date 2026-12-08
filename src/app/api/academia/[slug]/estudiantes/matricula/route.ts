/**
 * POST /api/academia/[slug]/estudiantes/matricula  (super-admin)
 * Matrícula en un solo paso (3.4): { userId, programaId, grupoId?,
 * valorPrograma, fechaInicio, planId?, aceptacion: 'presencial'|'en_linea',
 * aceptadoPor?, nombre?, documento?, confirmo? } — cursos del programa,
 * grupo, plan de cuotas y constancia de aceptación.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { matriculaCompleta } from '~/server/academy/matricula';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await matriculaCompleta(academia, cuenta.userId, body),
      { status: 201 }
    );
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: matrícula en un paso');
  }
}
