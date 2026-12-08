/**
 * GET /api/academia/[slug]/finanzas/solicitudes-certificado  (super-admin)
 * Solicitudes de certificado de los estudiantes, con deuda o sin ella (7.1).
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { listarSolicitudesCertificado } from '~/server/academy/solicitudes-certificado';

type Ctx = { params: Promise<{ slug: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    return NextResponse.json({
      solicitudes: await listarSolicitudesCertificado(academia.id),
    });
  } catch (error) {
    return respuestaDeError(error, 'solicitudes de certificado: listar');
  }
}
