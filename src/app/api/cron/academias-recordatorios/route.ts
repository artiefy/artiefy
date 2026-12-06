/**
 * GET /api/cron/academias-recordatorios  (Vercel Cron, diario)
 * Recordatorios de cobro de las academias que los activaron (5.3) y conteo
 * de estudiantes por estado de mora (5.2: el estado se calcula al momento,
 * este registro deja la foto del día). Protegido con CRON_SECRET.
 */

import { type NextRequest } from 'next/server';

import { env } from '~/env';
import { enviarRecordatorios } from '~/server/academy/recordatorios';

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
    const resultado = await enviarRecordatorios();
    console.log('[CRON academias-recordatorios]', JSON.stringify(resultado));
    return Response.json({ ok: true, ...resultado });
  } catch (error) {
    console.error('[CRON academias-recordatorios] error:', error);
    return Response.json(
      { ok: false, error: error instanceof Error ? error.message : 'Error' },
      { status: 500 }
    );
  }
}
