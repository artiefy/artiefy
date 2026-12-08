/**
 * /api/academia/[slug]/estudiantes/acuerdo  (super-admin con Finanzas)
 *
 * POST   — { userId, numeroCuotas, primeraFecha } propone un acuerdo de
 *          pago con el saldo vencido (4.8); el estudiante lo acepta en línea.
 * DELETE — { userId, id } anula un acuerdo (si no tiene pagos).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import { anularAcuerdo, proponerAcuerdo } from '~/server/academy/acuerdos';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante } from '~/server/academy/cartera';

type Ctx = { params: Promise<{ slug: string }> };

const leer = async (request: NextRequest) =>
  (await request.json().catch(() => ({}))) as Record<string, unknown>;

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = await leer(request);
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!userId) throw new ErrorAcademia('Datos inválidos.');
    const c = await carteraEstudiante(academia.id, userId);
    const id = await proponerAcuerdo(academia.id, userId, cuenta.userId, body, {
      valorNeto: c.valorNeto,
      numeroCuotas: c.numeroCuotas,
      fechaInicio: c.estudiante.fechaInicio,
      programadas: c.programadas,
      pagos: c.pagos,
      fechaRetiro: c.retiro?.fecha ?? null,
      plan: c.plan,
    });
    return NextResponse.json({ ok: true, id }, { status: 201 });
  } catch (error) {
    return respuestaDeError(error, 'acuerdo: proponer');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = await leer(request);
    const userId = typeof body.userId === 'string' ? body.userId : '';
    const id = Number(body.id);
    if (!userId || !Number.isInteger(id)) {
      throw new ErrorAcademia('Datos inválidos.');
    }
    const c = await carteraEstudiante(academia.id, userId);
    await anularAcuerdo(academia.id, cuenta.userId, id, c.pagos);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'acuerdo: anular');
  }
}
