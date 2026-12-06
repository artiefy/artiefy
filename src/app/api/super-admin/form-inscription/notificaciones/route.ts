/**
 * Historial del correo "Nueva matrícula/compra" a Secretaría Académica.
 *
 * GET  ?q=&desde=&hasta=&soloVacios=1  → lista de envíos originales
 * GET  ?vista=<id>                      → { subject, html } del reenvío
 * POST { ids: number[] }                → reenvía esos envíos a Secretaría
 *
 * Solo super-admin.
 */

import { NextResponse } from 'next/server';

import {
  armarReenvio,
  listarNotificaciones,
  reenviarNotificacion,
} from '~/server/lib/emails/reenvioNotificacionAcademica';
import { authorizeRole } from '~/server/utils/apiAuth';

const MAX_POR_ENVIO = 10;

export async function GET(request: Request) {
  const acceso = await authorizeRole(['super-admin']);
  if (!acceso.ok) {
    return NextResponse.json(
      { error: 'No autorizado' },
      { status: acceso.status }
    );
  }

  const params = new URL(request.url).searchParams;
  const vista = params.get('vista');
  if (vista) {
    const id = Number(vista);
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: 'Id inválido' }, { status: 400 });
    }
    const correo = await armarReenvio(id);
    if (!correo) {
      return NextResponse.json(
        { error: 'No se encontró el estudiante de este envío' },
        { status: 404 }
      );
    }
    return NextResponse.json({ subject: correo.subject, html: correo.html });
  }

  try {
    const items = await listarNotificaciones({
      q: params.get('q') ?? undefined,
      desde: params.get('desde') ?? undefined,
      hasta: params.get('hasta') ?? undefined,
      soloVacios: params.get('soloVacios') === '1',
    });
    return NextResponse.json({ items });
  } catch (error) {
    console.error('[NOTIFICACIONES] error listando:', error);
    return NextResponse.json(
      { error: 'No se pudo cargar el historial' },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  const acceso = await authorizeRole(['super-admin']);
  if (!acceso.ok) {
    return NextResponse.json(
      { error: 'No autorizado' },
      { status: acceso.status }
    );
  }

  const body = (await request.json().catch(() => null)) as {
    ids?: unknown;
  } | null;
  const ids = Array.isArray(body?.ids)
    ? [
        ...new Set(
          body.ids.filter(
            (x): x is number => Number.isInteger(x) && (x as number) > 0
          )
        ),
      ]
    : [];
  if (ids.length === 0) {
    return NextResponse.json(
      { error: 'Selecciona al menos un envío' },
      { status: 400 }
    );
  }
  if (ids.length > MAX_POR_ENVIO) {
    return NextResponse.json(
      { error: `Máximo ${MAX_POR_ENVIO} por vez` },
      { status: 400 }
    );
  }

  // Uno por uno, con una pausa corta: Gmail corta las ráfagas.
  const resultados = [];
  for (const id of ids) {
    resultados.push(await reenviarNotificacion(id, acceso.userId));
    await new Promise((r) => setTimeout(r, 400));
  }
  return NextResponse.json({ resultados });
}

export const maxDuration = 60;
