import { and, desc, eq, gt, isNull } from 'drizzle-orm';

import { db } from '~/server/db';
import { academySoporteSesiones } from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Modo soporte de Artiefy (requisito 2.3). El super-admin de Artiefy abre
// una sesión de soporte con motivo para entrar al panel de una academia de
// la que no es miembro. Vence a las 2 horas. Mientras está activa ve un
// aviso fijo, y lo que cambia queda en el registro marcado como soporte.

const HORAS = 2;

export type SesionSoporte = typeof academySoporteSesiones.$inferSelect;

/** Sesión de soporte activa de ese usuario en esa academia, o null. */
export async function soporteActivo(
  academyId: number,
  userId: string
): Promise<SesionSoporte | null> {
  const [s] = await db
    .select()
    .from(academySoporteSesiones)
    .where(
      and(
        eq(academySoporteSesiones.academyId, academyId),
        eq(academySoporteSesiones.userId, userId),
        isNull(academySoporteSesiones.fin),
        gt(academySoporteSesiones.expira, new Date())
      )
    )
    .orderBy(desc(academySoporteSesiones.inicio))
    .limit(1)
    // SQL pendiente: sin modo soporte.
    .catch(() => []);
  return s ?? null;
}

export async function iniciarSoporte(
  academyId: number,
  usuario: { id: string; email: string },
  motivo: unknown
) {
  const texto = typeof motivo === 'string' ? motivo.trim() : '';
  if (texto.length < 5) {
    throw new ErrorAcademia('Escribe el motivo de la sesión de soporte.');
  }
  const activa = await soporteActivo(academyId, usuario.id);
  if (activa) return activa;
  const [nueva] = await db
    .insert(academySoporteSesiones)
    .values({
      academyId,
      userId: usuario.id,
      email: usuario.email,
      motivo: texto.slice(0, 500),
      expira: new Date(Date.now() + HORAS * 3_600_000),
    })
    .returning();
  return nueva!;
}

export async function terminarSoporte(academyId: number, userId: string) {
  await db
    .update(academySoporteSesiones)
    .set({ fin: new Date() })
    .where(
      and(
        eq(academySoporteSesiones.academyId, academyId),
        eq(academySoporteSesiones.userId, userId),
        isNull(academySoporteSesiones.fin)
      )
    );
}

export async function historialSoporte(academyId: number) {
  return db
    .select()
    .from(academySoporteSesiones)
    .where(eq(academySoporteSesiones.academyId, academyId))
    .orderBy(desc(academySoporteSesiones.inicio))
    .limit(30)
    .catch(() => []);
}
