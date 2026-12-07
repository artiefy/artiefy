import { eq } from 'drizzle-orm';

import { MORA_POR_DEFECTO } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import { academyConfiguracion } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Configuración institucional de una academia (1.6): escala y nota mínima,
// días de mora, periodos académicos, política de datos y textos legales,
// contacto y recordatorios automáticos. Sin fila (o sin el SQL
// scripts/academy_configuracion.sql) se usan los valores por defecto. Cada
// cambio queda en el registro de actividad con el valor anterior y el nuevo.

export interface Periodo {
  nombre: string;
  inicio: string;
  fin: string;
}

export interface ConfiguracionAcademia {
  notaMinima: number;
  notaMaxima: number;
  moraRestringidoDesde: number;
  moraSuspendidoDesde: number;
  periodos: Periodo[];
  politicaDatos: string;
  politicaVersion: string;
  textosLegales: string;
  contactoEmail: string;
  contactoTelefono: string;
  contactoDireccion: string;
  recordatoriosActivos: boolean;
  asistenciaMinima: number;
  alertasAsistencia: boolean;
  // false: el SQL aún no está ejecutado (no se puede guardar).
  disponible: boolean;
  updatedAt: string | null;
  updatedBy: string | null;
}

export const CONFIGURACION_POR_DEFECTO: ConfiguracionAcademia = {
  notaMinima: 3,
  notaMaxima: 5,
  moraRestringidoDesde: MORA_POR_DEFECTO.restringidoDesde,
  moraSuspendidoDesde: MORA_POR_DEFECTO.suspendidoDesde,
  periodos: [],
  politicaDatos: '',
  politicaVersion: '1',
  textosLegales: '',
  contactoEmail: '',
  contactoTelefono: '',
  contactoDireccion: '',
  recordatoriosActivos: false,
  asistenciaMinima: 80,
  alertasAsistencia: false,
  disponible: false,
  updatedAt: null,
  updatedBy: null,
};

export async function obtenerConfiguracion(
  academyId: number
): Promise<ConfiguracionAcademia> {
  try {
    const [fila] = await db
      .select()
      .from(academyConfiguracion)
      .where(eq(academyConfiguracion.academyId, academyId))
      .limit(1);
    if (!fila) return { ...CONFIGURACION_POR_DEFECTO, disponible: true };
    return {
      notaMinima: fila.notaMinima,
      notaMaxima: fila.notaMaxima,
      moraRestringidoDesde: fila.moraRestringidoDesde,
      moraSuspendidoDesde: fila.moraSuspendidoDesde,
      periodos: fila.periodos ?? [],
      politicaDatos: fila.politicaDatos ?? '',
      politicaVersion: fila.politicaVersion,
      textosLegales: fila.textosLegales ?? '',
      contactoEmail: fila.contactoEmail ?? '',
      contactoTelefono: fila.contactoTelefono ?? '',
      contactoDireccion: fila.contactoDireccion ?? '',
      recordatoriosActivos: fila.recordatoriosActivos,
      asistenciaMinima: fila.asistenciaMinima,
      alertasAsistencia: fila.alertasAsistencia,
      disponible: true,
      updatedAt: fila.updatedAt.toISOString(),
      updatedBy: fila.updatedBy,
    };
  } catch {
    // Tabla aún no creada: valores por defecto, sin poder guardar.
    return CONFIGURACION_POR_DEFECTO;
  }
}

/** Días de mora configurados (para la mora y el reporte de cartera). */
export async function configuracionMora(academyId: number) {
  const c = await obtenerConfiguracion(academyId);
  return {
    restringidoDesde: c.moraRestringidoDesde,
    suspendidoDesde: c.moraSuspendidoDesde,
  };
}

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
const texto = (v: unknown, max: number) =>
  typeof v === 'string' ? v.trim().slice(0, max) : '';

const ETIQUETAS: Partial<Record<keyof ConfiguracionAcademia, string>> = {
  notaMinima: 'Nota mínima',
  notaMaxima: 'Nota máxima',
  moraRestringidoDesde: 'Restringido desde (días)',
  moraSuspendidoDesde: 'Suspendido desde (días)',
  politicaVersion: 'Versión de la política de datos',
  recordatoriosActivos: 'Recordatorios automáticos',
  asistenciaMinima: 'Asistencia mínima (%)',
  alertasAsistencia: 'Alertas de asistencia',
  contactoEmail: 'Correo de contacto',
  contactoTelefono: 'Teléfono de contacto',
  contactoDireccion: 'Dirección',
};

export async function guardarConfiguracion(
  academyId: number,
  actor: string,
  body: Record<string, unknown>
): Promise<ConfiguracionAcademia> {
  const actual = await obtenerConfiguracion(academyId);
  if (!actual.disponible) {
    throw new ErrorAcademia(
      'Falta ejecutar scripts/academy_configuracion.sql para guardar la configuración.',
      503
    );
  }

  const numero = (v: unknown, def: number) =>
    v == null || v === '' ? def : Number(v);
  const notaMinima = numero(body.notaMinima, actual.notaMinima);
  const notaMaxima = numero(body.notaMaxima, actual.notaMaxima);
  if (
    !Number.isFinite(notaMinima) ||
    !Number.isFinite(notaMaxima) ||
    notaMaxima <= 0 ||
    notaMinima < 0 ||
    notaMinima > notaMaxima
  ) {
    throw new ErrorAcademia(
      'La nota mínima debe estar entre 0 y la nota máxima.'
    );
  }
  const restringido = numero(
    body.moraRestringidoDesde,
    actual.moraRestringidoDesde
  );
  const suspendido = numero(
    body.moraSuspendidoDesde,
    actual.moraSuspendidoDesde
  );
  if (
    !Number.isInteger(restringido) ||
    !Number.isInteger(suspendido) ||
    restringido < 1 ||
    suspendido <= restringido ||
    suspendido > 365
  ) {
    throw new ErrorAcademia(
      'Los días de mora deben ser enteros: restringido desde 1 y suspendido después de restringido (máx. 365).'
    );
  }

  const asistenciaMinima = numero(
    body.asistenciaMinima,
    actual.asistenciaMinima
  );
  if (
    !Number.isInteger(asistenciaMinima) ||
    asistenciaMinima < 0 ||
    asistenciaMinima > 100
  ) {
    throw new ErrorAcademia(
      'La asistencia mínima debe ser un porcentaje entero entre 0 y 100.'
    );
  }

  const periodos: Periodo[] = [];
  if (Array.isArray(body.periodos)) {
    for (const p of body.periodos.slice(0, 40)) {
      const o = (p && typeof p === 'object' ? p : {}) as Record<
        string,
        unknown
      >;
      const nombre = texto(o.nombre, 60);
      const inicio = texto(o.inicio, 10);
      const fin = texto(o.fin, 10);
      if (!nombre && !inicio && !fin) continue;
      if (!nombre || !FECHA_RE.test(inicio) || !FECHA_RE.test(fin)) {
        throw new ErrorAcademia(
          'Cada periodo necesita nombre, fecha de inicio y de fin.'
        );
      }
      if (fin < inicio) {
        throw new ErrorAcademia(
          `El periodo ${nombre} termina antes de empezar.`
        );
      }
      periodos.push({ nombre, inicio, fin });
    }
  }

  const politicaDatos = texto(body.politicaDatos, 50_000);
  // Si cambia el texto de la política, sube la versión (7.2): se pedirá
  // aceptar la nueva.
  const politicaVersion =
    politicaDatos !== actual.politicaDatos && actual.politicaDatos
      ? String((parseInt(actual.politicaVersion, 10) || 1) + 1)
      : actual.politicaVersion;

  const nueva = {
    notaMinima,
    notaMaxima,
    moraRestringidoDesde: restringido,
    moraSuspendidoDesde: suspendido,
    periodos,
    politicaDatos,
    politicaVersion,
    textosLegales: texto(body.textosLegales, 50_000),
    contactoEmail: texto(body.contactoEmail, 200),
    contactoTelefono: texto(body.contactoTelefono, 60),
    contactoDireccion: texto(body.contactoDireccion, 300),
    recordatoriosActivos:
      typeof body.recordatoriosActivos === 'boolean'
        ? body.recordatoriosActivos
        : actual.recordatoriosActivos,
    asistenciaMinima,
    alertasAsistencia:
      typeof body.alertasAsistencia === 'boolean'
        ? body.alertasAsistencia
        : actual.alertasAsistencia,
  };

  const fila = {
    ...nueva,
    politicaDatos: nueva.politicaDatos || null,
    textosLegales: nueva.textosLegales || null,
    contactoEmail: nueva.contactoEmail || null,
    contactoTelefono: nueva.contactoTelefono || null,
    contactoDireccion: nueva.contactoDireccion || null,
    updatedAt: new Date(),
    updatedBy: actor,
  };
  await db
    .insert(academyConfiguracion)
    .values({ academyId, ...fila })
    .onConflictDoUpdate({ target: academyConfiguracion.academyId, set: fila });

  // Quién y cuándo: el registro guarda cada valor anterior → nuevo.
  const cambios = (Object.keys(nueva) as (keyof typeof nueva)[])
    .filter((k) => JSON.stringify(nueva[k]) !== JSON.stringify(actual[k]))
    .map((k) =>
      ETIQUETAS[k]
        ? `${ETIQUETAS[k]}: ${String(actual[k])} → ${String(nueva[k])}`
        : `${k} actualizado`
    );
  if (cambios.length) {
    await registrarLog(
      academyId,
      'Configuración institucional',
      cambios.join(' · ')
    );
  }
  return obtenerConfiguracion(academyId);
}
