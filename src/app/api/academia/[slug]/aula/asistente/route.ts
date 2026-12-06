/**
 * POST /api/academia/[slug]/aula/asistente  (cuentas de la academia)
 * { mensajes: [{ role, content }], courseId? } — respuesta del asistente de
 * IA con el contexto de los cursos del estudiante en la academia.
 * Límite: 30 mensajes por día por cuenta y academia (gasta créditos de
 * OpenAI).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

import { env } from '~/env';
import { ErrorAcademia } from '~/server/academy/academias';
import {
  type MensajeChat,
  responderAsistente,
} from '~/server/academy/aula-asistente';
import { respuestaDeError } from '~/server/academy/autorizacion';
import { cuentaDelAula } from '~/server/academy/mora';
import { ACADEMY_ROLES } from '~/server/db/schema';

type Ctx = { params: Promise<{ slug: string }> };

const limite = new Ratelimit({
  redis: new Redis({
    url: env.UPSTASH_REDIS_REST_URL,
    token: env.UPSTASH_REDIS_REST_TOKEN,
  }),
  limiter: Ratelimit.fixedWindow(30, '1 d'),
  prefix: 'academia-aula-asistente',
});

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDelAula(
      (await params).slug,
      ACADEMY_ROLES
    );
    const { success } = await limite.limit(`${academia.id}:${cuenta.userId}`);
    if (!success) {
      throw new ErrorAcademia(
        'Llegaste al límite de 30 preguntas por hoy. Vuelve mañana.',
        429
      );
    }
    const body = (await request.json().catch(() => ({}))) as {
      mensajes?: MensajeChat[];
      courseId?: unknown;
    };
    const courseId = Number(body.courseId);
    const respuesta = await responderAsistente(
      academia,
      cuenta.userId,
      cuenta.name?.split(' ')[0] ?? 'estudiante',
      cuenta.role !== 'estudiante',
      Number.isInteger(courseId) ? courseId : null,
      Array.isArray(body.mensajes) ? body.mensajes : []
    );
    return NextResponse.json({ respuesta });
  } catch (error) {
    return respuestaDeError(error, 'aula: asistente');
  }
}
