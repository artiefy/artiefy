/**
 * /api/academia/[slug]/finanzas/descuentos  (super-admin de esa academia)
 *
 * GET  — descuentos y becas (?userId= para uno) y si la cuenta puede
 *        aprobarlos (permiso Finanzas).
 * POST — { userIds[], alcance, referencia?, tipo, valor, motivo } crea un
 *        descuento por estudiante; queda pendiente de aprobación (4.4).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  crearDescuento,
  listarDescuentos,
  puedeAprobarDescuentos,
} from '~/server/academy/descuentos';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const userId = request.nextUrl.searchParams.get('userId') ?? undefined;
    const [descuentos, puedeAprobar] = await Promise.all([
      listarDescuentos(academia.id, userId),
      puedeAprobarDescuentos(academia.id, cuenta.userId),
    ]);
    return NextResponse.json({ descuentos, puedeAprobar, yo: cuenta.userId });
  } catch (error) {
    return respuestaDeError(error, 'descuentos: listar');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const creados = await crearDescuento(academia.id, cuenta.userId, body);
    await registrarLog(
      academia.id,
      'Descuento creado (pendiente)',
      `${creados} estudiante(s): ${String(body.motivo ?? '').slice(0, 120)}`
    );
    return NextResponse.json({ ok: true, creados }, { status: 201 });
  } catch (error) {
    return respuestaDeError(error, 'descuentos: crear');
  }
}
