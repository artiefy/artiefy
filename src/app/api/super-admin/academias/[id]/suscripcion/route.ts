/**
 * /api/super-admin/academias/[id]/suscripcion  (solo super-admin de Artiefy)
 *
 * GET — estado de la suscripción de la academia con Artiefy (5.9).
 * PUT — { estado: 'al_dia'|'mora'|'suspendida', nota? } lo cambia.
 */

import { NextResponse } from 'next/server';

import {
  esSuperAdminArtiefy,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  cambiarSuscripcion,
  estadoSuscripcion,
} from '~/server/academy/suscripcion';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  if (!(await esSuperAdminArtiefy())) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    return NextResponse.json(
      await estadoSuscripcion(Number((await params).id))
    );
  } catch (error) {
    return respuestaDeError(error, 'suscripción: leer');
  }
}

export async function PUT(request: Request, { params }: Ctx) {
  const userId = await esSuperAdminArtiefy();
  if (!userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await cambiarSuscripcion(Number((await params).id), userId, body)
    );
  } catch (error) {
    return respuestaDeError(error, 'suscripción: cambiar');
  }
}
