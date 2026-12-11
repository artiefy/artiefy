/**
 * GET /api/academia/[slug]/finanzas/facturas  (super-admin)
 * Cola de facturación electrónica de la academia (6.6).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { listarFacturas } from '~/server/academy/facturas';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json(await listarFacturas(academia.id));
  } catch (error) {
    return respuestaDeError(error, 'facturas: listar');
  }
}
