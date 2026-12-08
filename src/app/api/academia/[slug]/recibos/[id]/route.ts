/**
 * GET /api/academia/[slug]/recibos/[id]  — PDF del recibo (6.5). El
 * super-admin de la academia descarga cualquiera; el estudiante, los suyos.
 */

import { type NextRequest, NextResponse } from 'next/server';

import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { carteraEstudiante } from '~/server/academy/cartera';
import { pdfRecibo, reciboParaDescargar } from '~/server/academy/recibos';

type Ctx = { params: Promise<{ slug: string; id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { slug, id } = await params;
    const { academia, cuenta } = await cuentaDeAcademia(slug, [
      'super-admin',
      'estudiante',
    ]);
    const recibo = await reciboParaDescargar(
      academia.id,
      Number(id),
      cuenta.role === 'super-admin' ? null : cuenta.userId
    );
    const cartera = await carteraEstudiante(academia.id, recibo.userId);
    const pdf = pdfRecibo(academia, recibo, cartera.estudiante);
    return new NextResponse(pdf, {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="recibo-${recibo.consecutivo}.pdf"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    return respuestaDeError(error, 'recibos: descargar');
  }
}
