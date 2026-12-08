/**
 * /api/academia/[slug]/anuncios  (super-admin de esa academia)
 *
 * GET  — anuncios enviados con su historial (entregados y fallidos).
 * POST — { destinoTipo: 'todos'|'grupo'|'programa', destinoId?, asunto,
 *        mensaje, incluirAcudientes } envía el anuncio (8.4). Limitado a
 *        10 anuncios por hora.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { env } from '~/env';
import { ErrorAcademia } from '~/server/academy/academias';
import { enviarAnuncio, listarAnuncios } from '~/server/academy/anuncios';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';

type Ctx = { params: Promise<{ slug: string }> };

const ratelimit = new Ratelimit({
  redis: new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  }),
  limiter: Ratelimit.slidingWindow(10, '1 h'),
  prefix: 'academia:anuncios',
});

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json({ anuncios: await listarAnuncios(academia.id) });
  } catch (error) {
    return respuestaDeError(error, 'anuncios: listar');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const { success } = await ratelimit.limit(String(academia.id));
    if (!success) {
      throw new ErrorAcademia('Demasiados anuncios en la última hora.', 429);
    }
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await enviarAnuncio(academia, cuenta.userId, body),
      { status: 201 }
    );
  } catch (error) {
    return respuestaDeError(error, 'anuncios: enviar');
  }
}
