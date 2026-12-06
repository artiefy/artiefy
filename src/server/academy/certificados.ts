import { createHmac, timingSafeEqual } from 'node:crypto';

import { env } from '~/env';

import 'server-only';

// Código de verificación de las constancias de una academia (requisito 3.9).
// No necesita tabla: el código lleva la cuenta (fila de academy_users) y el
// curso, firmados con HMAC por academia. La página pública /verificar/<código>
// del subdominio lo valida y muestra los datos sin nada de cartera.
//
// Formato: <cuenta base36>-<curso base36>-<firma 10 hex>, en mayúsculas.

const firma = (academyId: number, cuentaId: number, courseId: number) =>
  createHmac('sha256', `${env.CLERK_SECRET_KEY}:constancias-academia`)
    .update(`${academyId}.${cuentaId}.${courseId}`)
    .digest('hex')
    .slice(0, 10)
    .toUpperCase();

export function codigoConstancia(
  academyId: number,
  cuentaId: number,
  courseId: number
): string {
  return [
    cuentaId.toString(36),
    courseId.toString(36),
    firma(academyId, cuentaId, courseId),
  ]
    .join('-')
    .toUpperCase();
}

/** Ids del código si la firma es válida para esa academia; si no, null. */
export function leerCodigoConstancia(
  academyId: number,
  codigo: string
): { cuentaId: number; courseId: number } | null {
  const m = /^([0-9A-Z]{1,10})-([0-9A-Z]{1,10})-([0-9A-F]{10})$/.exec(
    codigo.trim().toUpperCase()
  );
  if (!m) return null;
  const cuentaId = parseInt(m[1]!, 36);
  const courseId = parseInt(m[2]!, 36);
  if (!Number.isSafeInteger(cuentaId) || !Number.isSafeInteger(courseId)) {
    return null;
  }
  const esperada = Buffer.from(firma(academyId, cuentaId, courseId));
  const recibida = Buffer.from(m[3]!);
  if (
    esperada.length !== recibida.length ||
    !timingSafeEqual(esperada, recibida)
  ) {
    return null;
  }
  return { cuentaId, courseId };
}
