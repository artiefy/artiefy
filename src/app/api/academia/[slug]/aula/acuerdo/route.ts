/**
 * POST /api/academia/[slug]/aula/acuerdo  (estudiante)
 * { nombre } acepta el acuerdo de pago propuesto (4.8): las cuotas
 * originales quedan "en acuerdo" y vuelve a estar al día mientras pague las
 * nuevas. Guarda quién aceptó, cuándo y la IP.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { aceptarAcuerdo } from '~/server/academy/acuerdos';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    // Sin cuentaDelAula: aceptar el acuerdo debe poderse aun en mora.
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'estudiante',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      nombre?: unknown;
    };
    const id = await aceptarAcuerdo(academia.id, cuenta.userId, {
      nombre: body.nombre,
      ip: request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null,
    });
    return NextResponse.json({ ok: true, id });
  } catch (error) {
    return respuestaDeError(error, 'aula: aceptar acuerdo');
  }
}
