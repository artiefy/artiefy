/**
 * /api/super-admin/academias/usura  (solo super-admin de Artiefy)
 *
 * GET  — tasas de usura cargadas (últimos 36 meses) y la vigente.
 * POST — { mes: 'AAAA-MM', tasaEa } carga o corrige la tasa de un mes. Es
 *        el tope del interés de mora de todas las academias (4.7).
 */

import { NextResponse } from 'next/server';

import {
  esSuperAdminArtiefy,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  listarUsura,
  registrarUsura,
  tasaUsuraVigente,
} from '~/server/academy/cobro';

export async function GET() {
  if (!(await esSuperAdminArtiefy())) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const [tasas, vigente] = await Promise.all([
      listarUsura(),
      tasaUsuraVigente(),
    ]);
    return NextResponse.json({ tasas, vigente });
  } catch (error) {
    return respuestaDeError(error, 'usura: listar');
  }
}

export async function POST(request: Request) {
  const userId = await esSuperAdminArtiefy();
  if (!userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json({
      ok: true,
      ...(await registrarUsura(userId, body)),
    });
  } catch (error) {
    return respuestaDeError(error, 'usura: registrar');
  }
}
