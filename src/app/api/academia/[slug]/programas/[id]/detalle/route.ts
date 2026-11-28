/**
 * /api/academia/[slug]/programas/[id]/detalle  (super-admin de la academia)
 *
 * GET  — ficha, materias (cursos) y estudiantes del programa.
 * POST { userIds } — los matricula en todos los cursos del programa.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { registrarLog } from '~/server/academy/logs';
import {
  detallePrograma,
  matricularEnPrograma,
} from '~/server/academy/programa-detalle';

type Ctx = { params: Promise<{ slug: string; id: string }> };

const resolver = async (params: Ctx['params']) => {
  const { slug, id } = await params;
  const { academia } = await cuentaDeAcademia(slug, ['super-admin']);
  const programaId = Number(id);
  if (!Number.isInteger(programaId))
    throw new ErrorAcademia('Datos inválidos.');
  return { academia, programaId };
};

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, programaId } = await resolver(params);
    return NextResponse.json(await detallePrograma(academia.id, programaId));
  } catch (error) {
    return respuestaDeError(error, 'programas: detalle');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, programaId } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as {
      userIds?: unknown;
    };
    const userIds = Array.isArray(body.userIds)
      ? body.userIds.filter((u): u is string => typeof u === 'string')
      : [];
    const nuevas = await matricularEnPrograma(academia.id, programaId, userIds);
    await registrarLog(
      academia.id,
      'Matrícula en programa',
      `${userIds.length} estudiante(s) · programa ${programaId}`
    );
    return NextResponse.json({ ok: true, nuevas });
  } catch (error) {
    return respuestaDeError(error, 'programas: matricular');
  }
}
