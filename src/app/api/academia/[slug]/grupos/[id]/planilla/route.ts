/**
 * /api/academia/[slug]/grupos/[id]/planilla  (super-admin de la academia)
 *
 * GET    — grupo, estudiantes, fechas y asistencia.
 * POST   { fecha (YYYY-MM-DD), titulo? } — agrega una fecha de clase.
 * PUT    { sesionId, userId, estado | null } — marca la asistencia.
 * DELETE ?sesionId= — quita una fecha (y sus marcas).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  agregarSesion,
  marcarAsistencia,
  planillaGrupo,
  quitarSesion,
} from '~/server/academy/planilla';

type Ctx = { params: Promise<{ slug: string; id: string }> };

const resolver = async (params: Ctx['params']) => {
  const { slug, id } = await params;
  const { academia } = await cuentaDeAcademia(slug, ['super-admin']);
  const grupoId = Number(id);
  if (!Number.isInteger(grupoId)) throw new ErrorAcademia('Datos inválidos.');
  return { academia, grupoId };
};

const cuerpo = async (request: NextRequest) =>
  (await request.json().catch(() => ({}))) as Record<string, unknown>;

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, grupoId } = await resolver(params);
    return NextResponse.json(await planillaGrupo(academia.id, grupoId));
  } catch (error) {
    return respuestaDeError(error, 'planilla: ver');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, grupoId } = await resolver(params);
    await agregarSesion(academia.id, grupoId, await cuerpo(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'planilla: agregar fecha');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, grupoId } = await resolver(params);
    await marcarAsistencia(academia.id, grupoId, await cuerpo(request));
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'planilla: marcar');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, grupoId } = await resolver(params);
    const sesionId = Number(request.nextUrl.searchParams.get('sesionId'));
    if (!Number.isInteger(sesionId))
      throw new ErrorAcademia('Datos inválidos.');
    await quitarSesion(academia.id, grupoId, sesionId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'planilla: quitar fecha');
  }
}
