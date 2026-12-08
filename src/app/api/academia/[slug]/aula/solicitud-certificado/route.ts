/**
 * /api/academia/[slug]/aula/solicitud-certificado  (estudiante)
 *
 * GET  — sus solicitudes de certificado y su estado.
 * POST — { tipo, comentario?, quiereAcuerdo? } pide un certificado (7.1).
 *        Funciona aunque esté en mora: los certificados no se retienen.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  solicitarCertificado,
  solicitudesDeEstudiante,
} from '~/server/academy/solicitudes-certificado';

type Ctx = { params: Promise<{ slug: string }> };

const resolver = async (params: Ctx['params']) =>
  cuentaDeAcademia((await params).slug, ['estudiante']);

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await resolver(params);
    return NextResponse.json({
      solicitudes: await solicitudesDeEstudiante(academia.id, cuenta.userId),
    });
  } catch (error) {
    return respuestaDeError(error, 'aula: solicitudes de certificado');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    return NextResponse.json(
      await solicitarCertificado(academia, cuenta.userId, body),
      { status: 201 }
    );
  } catch (error) {
    return respuestaDeError(error, 'aula: solicitar certificado');
  }
}
