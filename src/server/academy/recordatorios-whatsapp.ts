import { eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyRecordatoriosWhatsapp } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Canal WhatsApp de los recordatorios de cobro (5.3). Se envía desde el número
// de WhatsApp de Artiefy con una plantilla aprobada en Meta, porque fuera de
// la ventana de 24 h Meta no deja mandar texto libre. La plantilla recibe tres
// variables, en este orden: {{1}} nombre, {{2}} mensaje de la cuota y {{3}}
// enlace al estado de cuenta (donde está "Pagar ahora").

export interface ConfigWhatsapp {
  activo: boolean;
  plantilla: string;
  idioma: string;
  /** false si falta correr scripts/academy_whatsapp.sql. */
  disponible: boolean;
}

const VACIA: ConfigWhatsapp = {
  activo: false,
  plantilla: '',
  idioma: 'es',
  disponible: true,
};

export async function obtenerWhatsapp(
  academyId: number
): Promise<ConfigWhatsapp> {
  try {
    const [f] = await db
      .select()
      .from(academyRecordatoriosWhatsapp)
      .where(eq(academyRecordatoriosWhatsapp.academyId, academyId))
      .limit(1);
    if (!f) return VACIA;
    return {
      activo: f.activo,
      plantilla: f.plantilla,
      idioma: f.idioma,
      disponible: true,
    };
  } catch {
    return { ...VACIA, disponible: false };
  }
}

const PLANTILLA_RE = /^[a-z0-9_]{1,512}$/;
const IDIOMA_RE = /^[a-z]{2}(_[A-Z]{2})?$/;

export async function guardarWhatsapp(
  academyId: number,
  userId: string,
  body: Record<string, unknown>
): Promise<ConfigWhatsapp> {
  const activo = body.activo === true;
  const plantilla =
    typeof body.plantilla === 'string' ? body.plantilla.trim() : '';
  const idioma =
    typeof body.idioma === 'string' && body.idioma.trim()
      ? body.idioma.trim()
      : 'es';
  if (activo && !PLANTILLA_RE.test(plantilla)) {
    throw new ErrorAcademia(
      'Escribe el nombre exacto de la plantilla aprobada en Meta (minúsculas, números y guion bajo).',
      400
    );
  }
  if (!IDIOMA_RE.test(idioma)) {
    throw new ErrorAcademia('El idioma debe ser como "es" o "es_CO".', 400);
  }
  await db
    .insert(academyRecordatoriosWhatsapp)
    .values({ academyId, activo, plantilla, idioma, updatedBy: userId })
    .onConflictDoUpdate({
      target: academyRecordatoriosWhatsapp.academyId,
      set: {
        activo,
        plantilla,
        idioma,
        updatedBy: userId,
        updatedAt: new Date(),
      },
    });
  await registrarLog(
    academyId,
    'Recordatorios por WhatsApp',
    activo
      ? `Activados con la plantilla ${plantilla} (${idioma})`
      : 'Desactivados'
  );
  return obtenerWhatsapp(academyId);
}

/**
 * Número en formato internacional sin "+", como lo pide Meta. Los celulares
 * colombianos de 10 dígitos (3xx) reciben el 57. null si no parece válido.
 */
export function numeroWhatsapp(telefono: string | null | undefined) {
  const d = (telefono ?? '').replace(/\D/g, '');
  if (/^3\d{9}$/.test(d)) return `57${d}`;
  if (/^\d{11,15}$/.test(d)) return d;
  return null;
}
