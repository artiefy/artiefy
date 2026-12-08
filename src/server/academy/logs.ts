import { currentUser } from '@clerk/nextjs/server';
import { desc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyLogs } from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { soporteActivo } from './soporte';

import 'server-only';

// Registro de actividad de una academia (Estudiantes › Logs).

/**
 * Anota una acción hecha por la sesión actual en la academia. Nunca rompe la
 * operación que registra: si falla (p. ej. aún no se ejecutó
 * scripts/academy_logs.sql) solo se reporta en consola.
 */
export async function registrarLog(
  academyId: number,
  accion: string,
  detalle?: string
): Promise<void> {
  try {
    const usuario = await currentUser();
    // Modo soporte (2.3): lo que cambia Artiefy queda marcado.
    const soporte = usuario?.id
      ? await soporteActivo(academyId, usuario.id)
      : null;
    await db.insert(academyLogs).values({
      academyId,
      actorId: usuario?.id ?? null,
      actorEmail: usuario?.primaryEmailAddress?.emailAddress ?? null,
      accion: soporte ? `[Soporte Artiefy] ${accion}` : accion,
      detalle: soporte
        ? `${detalle ?? ''} (sesión de soporte #${soporte.id})`.trim()
        : (detalle ?? null),
    });
  } catch (error) {
    console.error('[ACADEMIAS] registrar log:', error);
  }
}

export async function listarLogs(academyId: number, limite = 300) {
  return withRetry(() =>
    db
      .select()
      .from(academyLogs)
      .where(eq(academyLogs.academyId, academyId))
      .orderBy(desc(academyLogs.createdAt))
      .limit(limite)
  );
}
