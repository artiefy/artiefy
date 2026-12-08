/**
 * GET  /api/academia/[slug]/estudiantes/cartera?userId=  (super-admin)
 *   Cartera del estudiante: valor del programa, cuotas, fechas programadas y
 *   pagos con comprobante y verificación, y si aceptó el plan (4.3).
 * POST { userId, cuotas[] } guarda las filas cambiadas ("Guardar cambios"):
 *   fecha programada, fecha real, método y valor de cada cuota.
 * El valor del programa y las cuotas van con PATCH /estudiantes
 * (valor_programa, numero_cuotas, cartera); comprobantes y verificación con
 * PATCH /finanzas/[id]/verificacion.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante, guardarCuotas } from '~/server/academy/cartera';
import { obtenerCobro, reglaRecargoConTope } from '~/server/academy/cobro';
import { registrarLog } from '~/server/academy/logs';
import { estadoAceptacion } from '~/server/academy/plan-aceptacion';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const userId = request.nextUrl.searchParams.get('userId') ?? '';
    if (!userId) throw new ErrorAcademia('Datos inválidos.');
    const cartera = await carteraEstudiante(academia.id, userId);
    const [aceptacion, recargo, cobro] = await Promise.all([
      estadoAceptacion(academia.id, userId, cartera),
      reglaRecargoConTope(academia.id),
      obtenerCobro(academia.id),
    ]);
    return NextResponse.json({
      ...cartera,
      // Aceptación en línea del plan (4.3).
      aceptacion,
      // Recargo por mora (4.7) y % de devolución por retiro (4.9).
      recargo,
      devolucionPorcentaje: cobro.devolucionPorcentaje,
    });
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: cartera');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
      cuotas?: unknown;
    };
    const userId = typeof body.userId === 'string' ? body.userId : '';
    if (!userId) throw new ErrorAcademia('Datos inválidos.');
    const ids = await guardarCuotas(
      academia.id,
      userId,
      cuenta.userId,
      body.cuotas
    );
    await registrarLog(
      academia.id,
      'Cartera actualizada',
      `${userId}: ${Object.keys(ids).join(', ')}`
    );
    return NextResponse.json({
      ids,
      cartera: await carteraEstudiante(academia.id, userId),
    });
  } catch (error) {
    return respuestaDeError(error, 'estudiantes: guardar cartera');
  }
}
