/**
 * /api/academia/[slug]/aula/plan-aceptacion  (estudiante)
 *
 * GET  — cronograma vigente y si falta aceptarlo.
 * POST — { aceptadoPor: 'estudiante' | 'acudiente', nombre, documento? }
 *        acepta el plan de pago vigente (4.3). Guarda fecha, hora, IP,
 *        navegador, versión de los términos y el cronograma.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { registrarLog } from '~/server/academy/logs';
import {
  aceptarPlan,
  estadoAceptacion,
} from '~/server/academy/plan-aceptacion';

type Ctx = { params: Promise<{ slug: string }> };

// Sin cuentaDelAula: aceptar el plan debe poderse aun en mora.
const resolver = async (params: Ctx['params']) =>
  cuentaDeAcademia((await params).slug, ['estudiante']);

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await resolver(params);
    return NextResponse.json(
      await estadoAceptacion(academia.id, cuenta.userId)
    );
  } catch (error) {
    return respuestaDeError(error, 'aula: estado del plan');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const id = await aceptarPlan(academia.id, academia.nombre, cuenta.userId, {
      aceptadoPor: body.aceptadoPor,
      nombre: body.nombre,
      documento: body.documento,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
      userAgent: request.headers.get('user-agent'),
    });
    await registrarLog(
      academia.id,
      'Plan de pago aceptado',
      `${cuenta.email} (aceptación #${id})`
    );
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return respuestaDeError(error, 'aula: aceptar plan');
  }
}
