import { eq } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  ACADEMY_SUSCRIPCION_ESTADOS,
  academySuscripcion,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Suscripción de la academia con Artiefy (requisito 5.9). La misma lógica
// de mora de los estudiantes, aplicada a la academia:
// - en mora: su admin pierde las funciones de gestión (las API responden
//   402) pero puede exportar todos sus datos; nada se borra.
// - suspendida: además, sus estudiantes ven un aviso neutral, sin mención
//   de deuda, y el aula queda cerrada.
// La cambia el super-admin de Artiefy desde el panel de la academia.

export type EstadoSuscripcion = (typeof ACADEMY_SUSCRIPCION_ESTADOS)[number];

export async function estadoSuscripcion(
  academyId: number
): Promise<{ estado: EstadoSuscripcion; nota: string | null }> {
  const [f] = await db
    .select({
      estado: academySuscripcion.estado,
      nota: academySuscripcion.nota,
    })
    .from(academySuscripcion)
    .where(eq(academySuscripcion.academyId, academyId))
    .limit(1)
    // SQL pendiente: al día.
    .catch(() => []);
  return f ?? { estado: 'al_dia', nota: null };
}

/** Lanza 402 si la academia está en mora o suspendida con Artiefy. */
export async function exigirSuscripcionAlDia(academyId: number) {
  const { estado } = await estadoSuscripcion(academyId);
  if (estado !== 'al_dia') {
    throw new ErrorAcademia(
      'La suscripción de la academia con Artiefy está en mora: por ahora solo puedes exportar tus datos. Comunícate con Artiefy para reactivarla.',
      402
    );
  }
}

/** Super-admin de Artiefy: cambia el estado de la suscripción. */
export async function cambiarSuscripcion(
  academyId: number,
  actor: string,
  body: Record<string, unknown>
) {
  const estado = ACADEMY_SUSCRIPCION_ESTADOS.find((e) => e === body.estado);
  if (!estado) throw new ErrorAcademia('Estado inválido.');
  const nota =
    typeof body.nota === 'string' && body.nota.trim()
      ? body.nota.trim().slice(0, 500)
      : null;
  const fila = { estado, nota, updatedBy: actor, updatedAt: new Date() };
  await db
    .insert(academySuscripcion)
    .values({ academyId, ...fila })
    .onConflictDoUpdate({ target: academySuscripcion.academyId, set: fila });
  await registrarLog(
    academyId,
    'Suscripción con Artiefy',
    `${estado}${nota ? ` · ${nota}` : ''}`
  );
  return estadoSuscripcion(academyId);
}
