/**
 * /api/academia/[slug]/cobro  (super-admin de esa academia)
 *
 * GET — recargo por mora, % de devolución por retiro y la tasa de usura
 *       vigente (tope del interés de mora).
 * PUT — { recargoTipo, recargoValor?, interesMoraEa?, devolucionPorcentaje }
 *       guarda; rechaza un interés por encima de la usura vigente (4.7).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  guardarCobro,
  obtenerCobro,
  tasaUsuraVigente,
} from '~/server/academy/cobro';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const [cobro, usura] = await Promise.all([
      obtenerCobro(academia.id),
      tasaUsuraVigente(),
    ]);
    return NextResponse.json({ cobro, usura });
  } catch (error) {
    return respuestaDeError(error, 'cobro: leer');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const cobro = await guardarCobro(academia.id, cuenta.userId, body);
    return NextResponse.json({ cobro, usura: await tasaUsuraVigente() });
  } catch (error) {
    return respuestaDeError(error, 'cobro: guardar');
  }
}
