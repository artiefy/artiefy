/**
 * /api/academia/[slug]/cursos/destacados  (super-admin de esa academia)
 *
 * GET  — cursos con sus marcas Top / Destacado.
 * POST — { courseId, tipo: 'top' | 'destacado', valor: boolean }.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  listarDestacados,
  marcarDestacado,
  type TipoDestacado,
  TIPOS_DESTACADO,
} from '~/server/academy/destacados';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json({ cursos: await listarDestacados(academia.id) });
  } catch (error) {
    return respuestaDeError(error, 'cursos: destacados');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      courseId?: unknown;
      tipo?: unknown;
      valor?: unknown;
    };
    const courseId = Number(body.courseId);
    const tipo = body.tipo as TipoDestacado;
    if (
      !Number.isInteger(courseId) ||
      !TIPOS_DESTACADO.includes(tipo) ||
      typeof body.valor !== 'boolean'
    ) {
      throw new ErrorAcademia('Datos inválidos.');
    }
    await marcarDestacado(academia.id, courseId, tipo, body.valor);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'cursos: marcar destacado');
  }
}
