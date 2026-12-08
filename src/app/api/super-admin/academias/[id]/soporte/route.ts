/**
 * /api/super-admin/academias/[id]/soporte  (solo super-admin de Artiefy)
 *
 * GET    — sesiones de soporte de la academia (quién, cuándo, motivo).
 * POST   — { motivo } abre una sesión de soporte de 2 horas (2.3).
 * DELETE — cierra la sesión de soporte activa.
 */

import { NextResponse } from 'next/server';

import { currentUser } from '@clerk/nextjs/server';

import { academiaPorId } from '~/server/academy/academias';
import {
  esSuperAdminArtiefy,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { registrarLog } from '~/server/academy/logs';
import {
  historialSoporte,
  iniciarSoporte,
  terminarSoporte,
} from '~/server/academy/soporte';

type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: Request, { params }: Ctx) {
  if (!(await esSuperAdminArtiefy())) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    return NextResponse.json({
      sesiones: await historialSoporte(Number((await params).id)),
    });
  } catch (error) {
    return respuestaDeError(error, 'soporte: historial');
  }
}

export async function POST(request: Request, { params }: Ctx) {
  const userId = await esSuperAdminArtiefy();
  if (!userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const id = Number((await params).id);
    const academia = await academiaPorId(id);
    if (!academia) {
      return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
    }
    const body = (await request.json().catch(() => ({}))) as {
      motivo?: unknown;
    };
    const u = await currentUser();
    const sesion = await iniciarSoporte(
      id,
      { id: userId, email: u?.primaryEmailAddress?.emailAddress ?? userId },
      body.motivo
    );
    await registrarLog(id, 'Inicio de sesión de soporte', sesion.motivo);
    return NextResponse.json({ ok: true, slug: academia.slug, sesion });
  } catch (error) {
    return respuestaDeError(error, 'soporte: iniciar');
  }
}

export async function DELETE(_request: Request, { params }: Ctx) {
  const userId = await esSuperAdminArtiefy();
  if (!userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const id = Number((await params).id);
    await registrarLog(id, 'Fin de sesión de soporte');
    await terminarSoporte(id, userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'soporte: terminar');
  }
}
