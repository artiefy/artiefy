import { and, desc, eq, ne } from 'drizzle-orm';
import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  timingSafeEqual,
} from 'node:crypto';

import { env } from '~/env';
import { calcularCartera, hoyBogota } from '~/lib/academy/cartera-calculo';
import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import {
  academyPagos,
  academyPayu,
  academyTransaccionesPayu,
} from '~/server/db/schema';
import { getCheckoutUrl } from '~/utils/paygateway/auth';
import { calculateSignature } from '~/utils/paygateway/signature';
import { formatValueForSignature } from '~/utils/paygateway/verifySignature';

import { type Academia, ErrorAcademia } from './academias';
import { carteraEstudiante } from './cartera';
import { registrarLog } from './logs';
import { emitirRecibo } from './recibos';

import 'server-only';

// PayU propio de cada academia (requisitos 6.1, 6.2, 6.4, 5.7, 4.5).
//
// - Cada academia conecta SU cuenta: el dinero llega directo a ella. La API
//   key se cifra con AES-256-GCM y nunca vuelve al navegador.
// - Fuera de producción siempre es sandbox (nada cobra una tarjeta real).
// - El monto lo calcula el servidor: el saldo de la próxima cuota.
// - La confirmación se verifica con la firma MD5 de la academia y es
//   idempotente: un pago aprobado se registra una sola vez. Al aprobarse se
//   registra el pago, se emite el recibo y la mora se recalcula al instante
//   (se calcula en cada consulta). Un PSE pendiente no reactiva a nadie.

// PayU publica estas credenciales de prueba: jamás valen en producción.
const DEMO = {
  merchantId: '508029',
  accountId: '512321',
  apiKey: '4Vj8eK4rloUd272L48hsrarnUA',
};

const clave = () =>
  createHash('sha256')
    .update(`${env.CLERK_SECRET_KEY}:payu-academias`)
    .digest();

function cifrar(texto: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', clave(), iv);
  const datos = Buffer.concat([c.update(texto, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), datos].map((b) => b.toString('base64')).join('.');
}

function descifrar(guardado: string): string {
  const [iv, tag, datos] = guardado
    .split('.')
    .map((p) => Buffer.from(p, 'base64'));
  const d = createDecipheriv('aes-256-gcm', clave(), iv!);
  d.setAuthTag(tag!);
  return Buffer.concat([d.update(datos!), d.final()]).toString('utf8');
}

const produccion = () => env.NODE_ENV === 'production';

export interface ConfigPayu {
  configurado: boolean;
  merchantId: string;
  accountId: string;
  modo: 'sandbox' | 'produccion';
  activo: boolean;
  // Modo con que se cobra de verdad (fuera de producción, siempre sandbox).
  modoEfectivo: 'sandbox' | 'produccion';
  disponible: boolean;
}

export async function obtenerPayu(academyId: number): Promise<ConfigPayu> {
  try {
    const [f] = await db
      .select()
      .from(academyPayu)
      .where(eq(academyPayu.academyId, academyId))
      .limit(1);
    if (!f) {
      return {
        configurado: false,
        merchantId: '',
        accountId: '',
        modo: 'sandbox',
        activo: false,
        modoEfectivo: 'sandbox',
        disponible: true,
      };
    }
    return {
      configurado: true,
      merchantId: f.merchantId,
      accountId: f.accountId,
      modo: f.modo,
      activo: f.activo,
      modoEfectivo: produccion() ? f.modo : 'sandbox',
      disponible: true,
    };
  } catch {
    return {
      configurado: false,
      merchantId: '',
      accountId: '',
      modo: 'sandbox',
      activo: false,
      modoEfectivo: 'sandbox',
      disponible: false,
    };
  }
}

export async function guardarPayu(
  academyId: number,
  actor: string,
  body: Record<string, unknown>
) {
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const merchantId = texto(body.merchantId);
  const accountId = texto(body.accountId);
  const apiKey = texto(body.apiKey);
  const modo = body.modo === 'produccion' ? 'produccion' : 'sandbox';
  if (!/^\d{3,12}$/.test(merchantId) || !/^\d{3,12}$/.test(accountId)) {
    throw new ErrorAcademia('El merchantId y el accountId son números.');
  }
  const actual = await obtenerPayu(academyId);
  if (!actual.disponible) {
    throw new ErrorAcademia('Falta ejecutar scripts/academy_payu.sql.', 503);
  }
  if (!apiKey && !actual.configurado) {
    throw new ErrorAcademia('Escribe la API key de PayU.');
  }
  if (
    modo === 'produccion' &&
    (merchantId === DEMO.merchantId ||
      accountId === DEMO.accountId ||
      apiKey === DEMO.apiKey)
  ) {
    throw new ErrorAcademia(
      'Esas son las credenciales de prueba públicas de PayU: no se pueden usar en producción.'
    );
  }
  const fila = {
    merchantId,
    accountId,
    modo,
    activo: body.activo !== false,
    updatedAt: new Date(),
    updatedBy: actor,
    ...(apiKey ? { apiKeyCifrada: cifrar(apiKey) } : {}),
  } as const;
  if (actual.configurado) {
    await db
      .update(academyPayu)
      .set(fila)
      .where(eq(academyPayu.academyId, academyId));
  } else {
    await db
      .insert(academyPayu)
      .values({ academyId, apiKeyCifrada: cifrar(apiKey), ...fila });
  }
  await registrarLog(
    academyId,
    'PayU configurado',
    `merchant ${merchantId} · ${modo}${apiKey ? ' · API key actualizada' : ''}`
  );
  return obtenerPayu(academyId);
}

async function credenciales(academyId: number) {
  const [f] = await db
    .select()
    .from(academyPayu)
    .where(eq(academyPayu.academyId, academyId))
    .limit(1)
    .catch(() => []);
  if (!f?.activo) return null;
  return {
    merchantId: f.merchantId,
    accountId: f.accountId,
    apiKey: descifrar(f.apiKeyCifrada),
    modo: (produccion() ? f.modo : 'sandbox') as 'sandbox' | 'produccion',
  };
}

/**
 * Lo que se cobra en línea: el saldo de la cuota abierta más antigua, bajo
 * un concepto de cuota que aún no tenga pago (así la suma de abonos sigue
 * exacta). null si no hay nada que pagar en línea.
 */
async function cobroPendiente(academyId: number, userId: string) {
  const c = await carteraEstudiante(academyId, userId);
  const resumen = calcularCartera({
    valorPrograma: c.valorNeto,
    numeroCuotas: c.numeroCuotas,
    fechaInicio: c.estudiante.fechaInicio,
    programadas: c.programadas,
    pagos: c.pagos,
    fechaRetiro: c.retiro?.fecha,
    acuerdo: c.acuerdo,
    plan: c.plan,
  });
  const proxima = resumen.proxima;
  if (!proxima || proxima.saldo <= 0) return null;
  const conPago = new Set(
    c.pagos
      .filter((p) => p.estado === 'pagado')
      .map((p) => p.concepto.toUpperCase())
  );
  const serie = proxima.concepto.startsWith('Acuerdo') ? 'Acuerdo' : 'Cuota';
  const libre = resumen.cuotas.find(
    (q) =>
      q.concepto.startsWith(serie) &&
      q.estado !== 'en_acuerdo' &&
      !conPago.has(q.concepto.toUpperCase())
  );
  if (!libre) return null;
  return {
    concepto: libre.concepto,
    monto: Math.round(proxima.saldo),
    estudiante: c.estudiante,
  };
}

export async function puedePagarEnLinea(academyId: number, userId: string) {
  const conf = await obtenerPayu(academyId);
  if (!conf.configurado || !conf.activo) return null;
  return cobroPendiente(academyId, userId);
}

/** Crea la transacción y devuelve el formulario firmado de WebCheckout. */
export async function iniciarPago(
  academia: Academia,
  userId: string,
  pagador: { email: string; nombre: string },
  volverA: string
) {
  const cred = await credenciales(academia.id);
  if (!cred) {
    throw new ErrorAcademia('La academia aún no tiene pagos en línea.', 409);
  }
  const cobro = await cobroPendiente(academia.id, userId);
  if (!cobro) {
    throw new ErrorAcademia(
      'No hay una cuota para pagar en línea. Si crees que es un error, comunícate con la academia.',
      409
    );
  }
  const referencia = `AC${academia.id}-${Date.now().toString(36)}-${randomBytes(3).toString('hex')}`;
  await db.insert(academyTransaccionesPayu).values({
    academyId: academia.id,
    userId,
    referencia,
    concepto: cobro.concepto,
    monto: cobro.monto,
  });
  const monto = cobro.monto.toFixed(2);
  const base = env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, '');
  return {
    url: getCheckoutUrl(cred.modo === 'produccion' ? 'production' : 'sandbox'),
    campos: {
      merchantId: cred.merchantId,
      accountId: cred.accountId,
      description: `${academia.nombre} · ${cobro.concepto}`,
      referenceCode: referencia,
      amount: monto,
      // Servicios educativos: excluidos de IVA.
      tax: '0',
      taxReturnBase: '0',
      currency: 'COP',
      signature: calculateSignature(
        cred.apiKey,
        cred.merchantId,
        referencia,
        monto,
        'COP'
      ),
      test: cred.modo === 'produccion' ? '0' : '1',
      buyerEmail: pagador.email,
      buyerFullName: pagador.nombre,
      responseUrl: urlAcademia(academia.slug, volverA, base),
      confirmationUrl: `${base}/api/academia/${academia.slug}/pagos/payu/confirmacion`,
    },
    concepto: cobro.concepto,
    monto: cobro.monto,
  };
}

const igual = (a: string, b: string) => {
  const x = Buffer.from(a.toLowerCase());
  const y = Buffer.from(b.toLowerCase());
  return x.length === y.length && timingSafeEqual(x, y);
};

/**
 * Confirmación de PayU (servidor a servidor). Verifica la firma con la API
 * key de la academia y el monto de la transacción; es idempotente.
 */
export async function confirmarPago(
  academia: Academia,
  datos: Record<string, string>
): Promise<{ ok: boolean; motivo?: string }> {
  const ref = datos.reference_sale ?? '';
  const [t] = await db
    .select()
    .from(academyTransaccionesPayu)
    .where(
      and(
        eq(academyTransaccionesPayu.referencia, ref),
        eq(academyTransaccionesPayu.academyId, academia.id)
      )
    )
    .limit(1)
    // Sin la tabla (SQL pendiente) no hay transacciones que confirmar.
    .catch(() => []);
  if (!t) return { ok: false, motivo: 'referencia desconocida' };
  const cred = await credenciales(academia.id);
  if (!cred || datos.merchant_id !== cred.merchantId) {
    return { ok: false, motivo: 'comercio no coincide' };
  }
  const valor = datos.value ?? '';
  const estado = datos.state_pol ?? '';
  const firma = createHash('md5')
    .update(
      [
        cred.apiKey,
        cred.merchantId,
        ref,
        formatValueForSignature(valor),
        datos.currency ?? '',
        estado,
      ].join('~')
    )
    .digest('hex');
  if (!igual(firma, datos.sign ?? '')) {
    return { ok: false, motivo: 'firma inválida' };
  }
  if (Math.round(Number(valor)) !== t.monto || datos.currency !== 'COP') {
    await registrarLog(
      academia.id,
      'PayU: monto distinto',
      `${ref}: esperado ${t.monto}, llegó ${valor} ${datos.currency}`
    );
    return { ok: false, motivo: 'monto distinto' };
  }

  const metodo = `PayU · ${datos.payment_method_name ?? 'en línea'}`;
  if (estado === '4') {
    // Solo la primera confirmación aprobada registra el pago.
    const [ganada] = await db
      .update(academyTransaccionesPayu)
      .set({
        estado: 'aprobado',
        metodo,
        payuTransaccion: datos.transaction_id ?? null,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(academyTransaccionesPayu.id, t.id),
          ne(academyTransaccionesPayu.estado, 'aprobado')
        )
      )
      .returning({ id: academyTransaccionesPayu.id });
    if (!ganada) return { ok: true, motivo: 'ya registrado' };
    const [pago] = await db
      .insert(academyPagos)
      .values({
        academyId: academia.id,
        userId: t.userId,
        concepto: t.concepto,
        monto: t.monto,
        fecha: hoyBogota(),
        metodo,
        estado: 'pagado',
        createdBy: 'payu',
      })
      .returning({ id: academyPagos.id });
    await db
      .update(academyTransaccionesPayu)
      .set({ pagoId: pago!.id })
      .where(eq(academyTransaccionesPayu.id, t.id));
    await emitirRecibo(academia.id, pago!.id);
    await registrarLog(
      academia.id,
      'Pago en línea aprobado',
      `${ref} · ${t.concepto} · $${t.monto} · ${metodo}`
    );
    return { ok: true };
  }
  // 7 = pendiente (PSE en proceso): no registra pago ni reactiva.
  const nuevo = estado === '7' ? 'pendiente' : 'rechazado';
  if (t.estado !== 'aprobado') {
    await db
      .update(academyTransaccionesPayu)
      .set({
        estado: nuevo,
        metodo,
        payuTransaccion: datos.transaction_id ?? null,
        detalle: datos.response_message_pol ?? null,
        updatedAt: new Date(),
      })
      .where(eq(academyTransaccionesPayu.id, t.id));
  }
  return { ok: true };
}

/** Transacciones y diferencias de conciliación para Finanzas (6.4). */
export async function transaccionesYConciliacion(academyId: number) {
  const [transacciones, pagosPayu] = await Promise.all([
    db
      .select()
      .from(academyTransaccionesPayu)
      .where(eq(academyTransaccionesPayu.academyId, academyId))
      .orderBy(desc(academyTransaccionesPayu.createdAt))
      .limit(200),
    db
      .select({
        id: academyPagos.id,
        concepto: academyPagos.concepto,
        monto: academyPagos.monto,
        estado: academyPagos.estado,
      })
      .from(academyPagos)
      .where(
        and(
          eq(academyPagos.academyId, academyId),
          eq(academyPagos.createdBy, 'payu')
        )
      ),
  ]);
  const diferencias: string[] = [];
  for (const t of transacciones) {
    if (t.estado !== 'aprobado') continue;
    const p = pagosPayu.find((x) => x.id === t.pagoId);
    if (!p)
      diferencias.push(
        `${t.referencia}: aprobada en PayU sin pago registrado.`
      );
    else if (p.estado !== 'pagado') {
      diferencias.push(`${t.referencia}: el pago registrado está ${p.estado}.`);
    } else if (p.monto !== t.monto) {
      diferencias.push(
        `${t.referencia}: montos distintos (${t.monto} vs ${p.monto}).`
      );
    }
  }
  for (const p of pagosPayu) {
    if (
      !transacciones.some((t) => t.pagoId === p.id && t.estado === 'aprobado')
    ) {
      diferencias.push(
        `Pago #${p.id} (${p.concepto}) sin transacción aprobada.`
      );
    }
  }
  return {
    transacciones: transacciones.map((t) => ({
      ...t,
      createdAt: t.createdAt.toISOString(),
      updatedAt: t.updatedAt.toISOString(),
    })),
    diferencias,
  };
}
