/**
 * GET /api/academia/[slug]/exportar  (super-admin de la academia)
 * Descarga un ZIP con todos los datos de la academia en CSV (7.7).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { exportarAcademia } from '~/server/academy/exportacion';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string }> };

export const maxDuration = 60;

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia(
      (await params).slug,
      ['super-admin'],
      { permitirEnMora: true }
    );
    const zip = await exportarAcademia(academia);
    await registrarLog(academia.id, 'Exportación completa', 'ZIP con CSV');
    const fecha = new Date().toISOString().slice(0, 10);
    return new NextResponse(new Uint8Array(zip), {
      headers: {
        'Content-Type': 'application/zip',
        'Content-Disposition': `attachment; filename="${academia.slug}-${fecha}.zip"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return respuestaDeError(error, 'academia: exportar');
  }
}
