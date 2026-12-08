/**
 * GET /api/cron/academias-mora  (Vercel Cron, todos los días 00:05 Bogotá)
 * Recalcula el estado de mora de los estudiantes de todas las academias
 * activas y deja el registro del día (5.2). Protegido con CRON_SECRET.
 */

import { type NextRequest } from 'next/server';

import { env } from '~/env';
import { recalcularMoraDiaria } from '~/server/academy/mora-diaria';

export const maxDuration = 300;

export async function GET(request: NextRequest) {
  if (!env.CRON_SECRET) {
    return Response.json(
      { error: 'CRON_SECRET no configurado' },
      { status: 500 }
    );
  }
  if (request.headers.get('authorization') !== `Bearer ${env.CRON_SECRET}`) {
    return Response.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const resultado = await recalcularMoraDiaria();
    console.log('[CRON academias-mora]', JSON.stringify(resultado));
    return Response.json({ ok: true, ...resultado });
  } catch (error) {
    console.error('[CRON academias-mora] error:', error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : 'Error' },
      { status: 500 }
    );
  }
}
