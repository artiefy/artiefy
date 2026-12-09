/**
 * POST /api/academia/[slug]/pagos/payu/confirmacion  (PÚBLICO: PayU)
 * Confirmación servidor a servidor de PayU (6.4). Se verifica la firma MD5
 * con la API key de la academia y el monto de la transacción; es
 * idempotente. Al aprobarse se registra el pago, se emite el recibo y la
 * mora se recalcula al instante (5.7).
 */

import { NextResponse } from 'next/server';

import { academiaPorSlug } from '~/server/academy/academias';
import { confirmarPago } from '~/server/academy/payu';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: Request, { params }: Ctx) {
  try {
    const academia = await academiaPorSlug((await params).slug);
    if (!academia) {
      return NextResponse.json({ error: 'No encontrada' }, { status: 404 });
    }
    const form = await request.formData().catch(() => null);
    const datos: Record<string, string> = {};
    form?.forEach((v, k) => {
      if (typeof v === 'string') datos[k] = v;
    });
    const r = await confirmarPago(academia, datos);
    if (!r.ok) {
      // Sin datos personales: solo la referencia y el motivo.
      console.warn(
        '[PAYU ACADEMIA] confirmación rechazada',
        datos.reference_sale,
        r.motivo
      );
      return NextResponse.json({ ok: false }, { status: 400 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error(
      '[PAYU ACADEMIA] error en la confirmación',
      error instanceof Error ? error.message : 'desconocido'
    );
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
