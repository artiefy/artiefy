/**
 * PATCH /api/academia/[slug]/finanzas/solicitudes-certificado/[id]
 * { estado: 'aprobada' | 'negada', nota } — decisión de la academia (7.1),
 * registrada y avisada al estudiante.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { decidirSolicitudCertificado } from '~/server/academy/solicitudes-certificado';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, ['super-admin']);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    await decidirSolicitudCertificado(
      academia,
      Number(id),
      cuenta.userId,
      body
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'solicitudes de certificado: decidir');
  }
}
