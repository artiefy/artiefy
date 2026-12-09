/**
 * POST /api/academia/[slug]/pagos/payu  (estudiante o acudiente)
 * { userId? } inicia el pago en línea de la próxima cuota (4.5, 2.6, 6.2):
 * el servidor calcula el monto, crea la transacción y devuelve el
 * formulario firmado de WebCheckout de la cuenta PayU de la academia.
 * Funciona aunque el estudiante esté en mora.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import { estudiantesACargo } from '~/server/academy/acudientes';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { iniciarPago } from '~/server/academy/payu';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDeAcademia((await params).slug, [
      'estudiante',
      'acudiente',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      userId?: unknown;
    };
    let userId = cuenta.userId;
    let volverA = '/dashboard/student/estado-de-cuenta?pago=1';
    if (cuenta.role === 'acudiente') {
      const pedido = typeof body.userId === 'string' ? body.userId : '';
      const suyos = await estudiantesACargo(academia.id, cuenta.email);
      if (!suyos.some((s) => s.userId === pedido)) {
        throw new ErrorAcademia('Ese estudiante no está a tu cargo.', 403);
      }
      userId = pedido;
      volverA = `/dashboard/acudiente?e=${encodeURIComponent(pedido)}&pago=1`;
    }
    return NextResponse.json(
      await iniciarPago(
        academia,
        userId,
        { email: cuenta.email, nombre: cuenta.name ?? cuenta.email },
        volverA
      )
    );
  } catch (error) {
    return respuestaDeError(error, 'pagos: iniciar PayU');
  }
}
