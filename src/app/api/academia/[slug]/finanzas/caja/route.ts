/**
 * /api/academia/[slug]/finanzas/caja  (super-admin de esa academia)
 *
 * GET  ?fecha=AAAA-MM-DD — recaudo del día por medio de pago, recibos
 *      emitidos y cierre (6.7), más los últimos cierres.
 * POST { fecha } — cierra la caja del día (permiso Finanzas).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { hoyBogota } from '~/lib/academy/cartera-calculo';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { cajaDelDia, cerrarCaja, ultimosCierres } from '~/server/academy/caja';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const fecha = request.nextUrl.searchParams.get('fecha') ?? hoyBogota();
    const [caja, cierres] = await Promise.all([
      cajaDelDia(academia.id, fecha),
      ultimosCierres(academia.id),
    ]);
    return NextResponse.json({ caja, cierres });
  } catch (error) {
    return respuestaDeError(error, 'caja: leer');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      fecha?: unknown;
    };
    const caja = await cerrarCaja(
      academia.id,
      typeof body.fecha === 'string' ? body.fecha : '',
      cuenta.userId
    );
    return NextResponse.json({
      caja,
      cierres: await ultimosCierres(academia.id),
    });
  } catch (error) {
    return respuestaDeError(error, 'caja: cerrar');
  }
}
