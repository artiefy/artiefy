import { and, desc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyAutorizaciones } from '~/server/db/schema';

import { obtenerConfiguracion } from './configuracion';

import 'server-only';

// Autorización de tratamiento de datos (7.2): si la academia publicó su
// política y el estudiante no ha aceptado la versión vigente, se le pide
// aceptarla al entrar. Sin el SQL (tabla ausente) no se pide nada.

export async function politicaPendiente(
  academyId: number,
  userId: string
): Promise<{ version: string } | null> {
  const config = await obtenerConfiguracion(academyId);
  if (!config.disponible || !config.politicaDatos) return null;
  try {
    const [ultima] = await db
      .select({ version: academyAutorizaciones.version })
      .from(academyAutorizaciones)
      .where(
        and(
          eq(academyAutorizaciones.academyId, academyId),
          eq(academyAutorizaciones.userId, userId)
        )
      )
      .orderBy(desc(academyAutorizaciones.createdAt))
      .limit(1);
    return ultima?.version === config.politicaVersion
      ? null
      : { version: config.politicaVersion };
  } catch {
    return null;
  }
}

export async function aceptarPolitica(
  academyId: number,
  userId: string,
  nombre: string,
  ip: string | null
) {
  const config = await obtenerConfiguracion(academyId);
  await db.insert(academyAutorizaciones).values({
    academyId,
    userId,
    version: config.politicaVersion,
    otorgadaPor: 'estudiante',
    nombreOtorgante: nombre,
    ip,
  });
  return config.politicaVersion;
}
