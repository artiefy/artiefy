import { desc, eq, sql } from 'drizzle-orm';

import { hoyBogota } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import {
  academies,
  academyMoraCorridas,
  academyMoraEstado,
  type CambioMora,
} from '~/server/db/schema';

import { reporteCartera } from './reporte-cartera';

import 'server-only';

// Recálculo diario de la mora (requisito 5.2). El estado de cada estudiante
// se calcula al momento en cada consulta (así cambia apenas se registra un
// pago, un acuerdo o una prórroga); esta tarea corre cada día a las 00:05 de
// Bogotá, guarda el estado de cada uno y deja el registro del día con cuántos
// se revisaron y cuántos cambiaron. Si corre dos veces el mismo día, la
// segunda no encuentra cambios nuevos: no hay duplicados.

export interface ResultadoMoraDiaria {
  academias: number;
  revisados: number;
  cambios: number;
}

export async function recalcularMoraAcademia(
  academyId: number,
  fecha = hoyBogota()
) {
  const [filas, previos] = await Promise.all([
    reporteCartera(academyId),
    db
      .select({
        userId: academyMoraEstado.userId,
        estado: academyMoraEstado.estado,
      })
      .from(academyMoraEstado)
      .where(eq(academyMoraEstado.academyId, academyId)),
  ]);
  const antes = new Map(previos.map((p) => [p.userId, p.estado]));
  const cambios: CambioMora[] = [];
  for (const f of filas) {
    const de = antes.get(f.userId) ?? 'al_dia';
    if (de === f.estado) continue;
    cambios.push({ userId: f.userId, nombre: f.nombre, de, a: f.estado });
    await db
      .insert(academyMoraEstado)
      .values({ academyId, userId: f.userId, estado: f.estado })
      .onConflictDoUpdate({
        target: [academyMoraEstado.academyId, academyMoraEstado.userId],
        set: { estado: f.estado, desde: new Date() },
      });
  }
  // Un registro por día; si vuelve a correr, suma lo nuevo (normalmente 0).
  await db
    .insert(academyMoraCorridas)
    .values({
      academyId,
      fecha,
      revisados: filas.length,
      cambios: cambios.length,
      detalle: cambios,
    })
    .onConflictDoUpdate({
      target: [academyMoraCorridas.academyId, academyMoraCorridas.fecha],
      set: {
        revisados: filas.length,
        cambios: sql`${academyMoraCorridas.cambios} + ${cambios.length}`,
        detalle: sql`${academyMoraCorridas.detalle} || ${JSON.stringify(cambios)}::jsonb`,
        createdAt: new Date(),
      },
    });
  return { revisados: filas.length, cambios: cambios.length };
}

export async function recalcularMoraDiaria(): Promise<ResultadoMoraDiaria> {
  const activas = await db
    .select({ id: academies.id })
    .from(academies)
    .where(eq(academies.activa, true));
  const total = { academias: 0, revisados: 0, cambios: 0 };
  for (const a of activas) {
    try {
      const r = await recalcularMoraAcademia(a.id);
      total.academias++;
      total.revisados += r.revisados;
      total.cambios += r.cambios;
    } catch (error) {
      console.error('[MORA DIARIA] academia', a.id, error);
    }
  }
  return total;
}

/** Últimos registros de la tarea (para el reporte de cartera). */
export async function corridasMora(academyId: number, limite = 14) {
  const filas = await db
    .select()
    .from(academyMoraCorridas)
    .where(eq(academyMoraCorridas.academyId, academyId))
    .orderBy(desc(academyMoraCorridas.fecha))
    .limit(limite)
    .catch(() => []);
  return filas.map((f) => ({
    fecha: f.fecha,
    revisados: f.revisados,
    cambios: f.cambios,
    detalle: f.detalle,
    createdAt: f.createdAt.toISOString(),
  }));
}
