import { currentUser } from '@clerk/nextjs/server';
import { eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academySeguridad } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Seguridad de acceso de una academia (requisito 2.7): segundo factor
// obligatorio para sus administradores y cierre de sesión por inactividad.
// Por defecto no se exige nada; al activar el segundo factor se comprueba
// que quien lo activa ya lo tenga, para no dejar a nadie por fuera.

export interface SeguridadAcademia {
  exigirSegundoFactor: boolean;
  inactividadMinutos: number;
  disponible: boolean;
}

const POR_DEFECTO: SeguridadAcademia = {
  exigirSegundoFactor: false,
  inactividadMinutos: 0,
  disponible: false,
};

export async function obtenerSeguridad(
  academyId: number
): Promise<SeguridadAcademia> {
  try {
    const [f] = await db
      .select()
      .from(academySeguridad)
      .where(eq(academySeguridad.academyId, academyId))
      .limit(1);
    return f
      ? {
          exigirSegundoFactor: f.exigirSegundoFactor,
          inactividadMinutos: f.inactividadMinutos,
          disponible: true,
        }
      : { ...POR_DEFECTO, disponible: true };
  } catch {
    return POR_DEFECTO;
  }
}

/** ¿La sesión actual tiene activado el segundo factor en Clerk? */
export async function tieneSegundoFactor(): Promise<boolean> {
  const u = await currentUser();
  return Boolean(u?.twoFactorEnabled);
}

/** Lanza 403 si la academia exige segundo factor y la sesión no lo tiene. */
export async function exigirSegundoFactor(academyId: number) {
  const s = await obtenerSeguridad(academyId);
  if (s.exigirSegundoFactor && !(await tieneSegundoFactor())) {
    throw new ErrorAcademia(
      'Esta academia exige segundo factor: actívalo en tu cuenta para continuar.',
      403
    );
  }
}

export async function guardarSeguridad(
  academyId: number,
  actor: string,
  body: Record<string, unknown>
) {
  const actual = await obtenerSeguridad(academyId);
  if (!actual.disponible) {
    throw new ErrorAcademia(
      'Falta ejecutar scripts/academy_seguridad_invitaciones.sql para guardar.',
      503
    );
  }
  const exigir = body.exigirSegundoFactor === true;
  const minutos = Number(body.inactividadMinutos ?? 0);
  if (!Number.isInteger(minutos) || minutos < 0 || minutos > 480) {
    throw new ErrorAcademia('Los minutos de inactividad van de 0 a 480.');
  }
  if (exigir && !(await tieneSegundoFactor())) {
    throw new ErrorAcademia(
      'Primero activa el segundo factor en tu propia cuenta; si no, quedarías por fuera.'
    );
  }
  const fila = {
    exigirSegundoFactor: exigir,
    inactividadMinutos: minutos,
    updatedAt: new Date(),
    updatedBy: actor,
  };
  await db
    .insert(academySeguridad)
    .values({ academyId, ...fila })
    .onConflictDoUpdate({ target: academySeguridad.academyId, set: fila });
  await registrarLog(
    academyId,
    'Seguridad de acceso',
    `Segundo factor: ${actual.exigirSegundoFactor ? 'sí' : 'no'} → ${exigir ? 'sí' : 'no'} · inactividad: ${actual.inactividadMinutos} → ${minutos} min`
  );
  return obtenerSeguridad(academyId);
}
