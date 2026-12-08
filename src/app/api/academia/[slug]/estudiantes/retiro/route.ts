/**
 * POST /api/academia/[slug]/estudiantes/retiro  (super-admin)
 * { userId, fecha, motivo } retira al estudiante (4.9): las cuotas que
 * vencen después de la fecha se anulan y quedan fuera del estado de cuenta
 * y del reporte de cartera. { userId, fecha: '' } deshace el retiro.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante } from '~/server/academy/cartera';
import { retirarEstudiante } from '~/server/academy/cobro';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
      fecha?: unknown;
      motivo?: unknown;
    };
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!userId) throw new ErrorAcademia('Datos inválidos.');
    const cartera = await carteraEstudiante(academia.id, userId);
    const fecha = await retirarEstudiante(
      academia.id,
      userId,
      body.fecha,
      body.motivo,
      {
        estado: cartera.estudiante.estado,
        estadoAnterior: cartera.retiro?.estadoAnterior ?? null,
      }
    );
    await registrarLog(
      academia.id,
      fecha ? 'Estudiante retirado' : 'Retiro deshecho',
      fecha
        ? `${cartera.estudiante.nombre} desde ${fecha}: ${String(body.motivo ?? '').slice(0, 200)}`
        : cartera.estudiante.nombre
    );
    return NextResponse.json({ ok: true, fecha });
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: retiro');
  }
}
