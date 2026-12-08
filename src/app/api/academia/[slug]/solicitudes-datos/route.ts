/**
 * /api/academia/[slug]/solicitudes-datos  (7.3)
 *
 * GET  — solicitudes de los titulares (super-admin de esa academia).
 * POST — PÚBLICO: { tipo, nombre, documento, email, descripcion } desde la
 *        página de política de datos del subdominio. Limitado por IP.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { env } from '~/env';
import { academiaPorSlug } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { registrarLog } from '~/server/academy/logs';
import {
  listarSolicitudes,
  radicarSolicitud,
} from '~/server/academy/solicitudes-datos';

type Ctx = { params: Promise<{ slug: string }> };

// Formulario público: 5 envíos por IP cada 10 minutos.
const ratelimit = new Ratelimit({
  redis: new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  }),
  limiter: Ratelimit.slidingWindow(5, '10 m'),
  prefix: 'academia:solicitud-datos',
});

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json({
      solicitudes: await listarSolicitudes(academia.id),
    });
  } catch (error) {
    return respuestaDeError(error, 'solicitudes de datos: listar');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const academia = await academiaPorSlug((await params).slug);
    if (!academia) {
      return NextResponse.json(
        { error: 'Academia no encontrada' },
        { status: 404 }
      );
    }
    const ip =
      request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
    const { success } = await ratelimit.limit(
      `${academia.id}:${ip ?? 'desconocida'}`
    );
    if (!success) {
      return NextResponse.json(
        { error: 'Demasiados envíos. Intenta de nuevo en unos minutos.' },
        { status: 429 }
      );
    }
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    const r = await radicarSolicitud(academia, body, ip);
    await registrarLog(
      academia.id,
      'Solicitud de datos radicada',
      `#${r.id} · vence ${r.fechaLimite}`
    );
    return NextResponse.json({ ok: true, ...r }, { status: 201 });
  } catch (error) {
    return respuestaDeError(error, 'solicitudes de datos: radicar');
  }
}
