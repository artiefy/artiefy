/**
 * /api/academia/[slug]/finanzas/planes  (super-admin de esa academia)
 *
 * GET    — plantillas de plan de pago (4.2).
 * POST   — { id?, nombre, tipo, numeroCuotas, cuotaInicial, periodicidad,
 *          diaVencimiento, descuentoContado } crea o edita una plantilla.
 * PUT    — { userId, planId } aplica la plantilla al plan del estudiante.
 * DELETE ?id= — borra la plantilla (no cambia los planes ya aplicados).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  aplicarPlan,
  eliminarPlan,
  guardarPlan,
  listarPlanes,
} from '~/server/academy/planes-pago';

type Ctx = { params: Promise<{ slug: string }> };

const resolver = async (params: Ctx['params']) =>
  cuentaDeAcademia((await params).slug, ['super-admin']);

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    return NextResponse.json({ planes: await listarPlanes(academia.id) });
  } catch (error) {
    return respuestaDeError(error, 'planes: listar');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const id = Number(body.id) || null;
    await guardarPlan(academia.id, id, body);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'planes: guardar');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
      planId?: unknown;
    };
    const plan = await aplicarPlan(
      academia.id,
      typeof body.userId === 'string' ? body.userId : '',
      Number(body.planId),
      cuenta.userId
    );
    return NextResponse.json({ ok: true, plan });
  } catch (error) {
    return respuestaDeError(error, 'planes: aplicar');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await resolver(params);
    await eliminarPlan(
      academia.id,
      Number(request.nextUrl.searchParams.get('id'))
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'planes: eliminar');
  }
}
