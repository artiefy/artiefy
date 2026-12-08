/**
 * /api/academia/[slug]/finanzas/conceptos  (super-admin de esa academia)
 *
 * GET    — catálogo de conceptos de cobro (4.1).
 * POST   — { id?, tipo, nombre, programaId?, periodo?, valor, iva,
 *          ivaPorcentaje? } crea o edita un concepto.
 * DELETE ?id= — lo borra (no cambia los planes ya asignados).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  eliminarConcepto,
  guardarConcepto,
  listarConceptos,
} from '~/server/academy/conceptos-cobro';

type Ctx = { params: Promise<{ slug: string }> };

const resolver = async (params: Ctx['params']) =>
  cuentaDeAcademia((await params).slug, ['super-admin']);

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    return NextResponse.json({ conceptos: await listarConceptos(academia.id) });
  } catch (error) {
    return respuestaDeError(error, 'conceptos: listar');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    await guardarConcepto(academia.id, Number(body.id) || null, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'conceptos: guardar');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    await eliminarConcepto(
      academia.id,
      Number(request.nextUrl.searchParams.get('id'))
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'conceptos: eliminar');
  }
}
