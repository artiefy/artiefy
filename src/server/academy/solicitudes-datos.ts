import { and, asc, eq, lte } from 'drizzle-orm';

import { hoyBogota } from '~/lib/academy/cartera-calculo';
import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import {
  ACADEMY_SOLICITUD_TIPOS,
  academySolicitudesDatos,
} from '~/server/db/schema';

import { type Academia, academiaPorId, ErrorAcademia } from './academias';
import { obtenerConfiguracion } from './configuracion';
import { transporteDe } from './correo';
import { registrarLog } from './logs';

import 'server-only';

// Consultas y reclamos de los titulares de datos (requisito 7.3, Ley 1581).
// Cualquier persona las radica en el subdominio de la academia (página de
// política de datos). Plazos: 10 días hábiles para consultas y 15 para
// reclamos, actualizaciones y supresiones. La academia ve cada solicitud
// con su fecha límite y recibe una alerta por correo 2 días antes de vencer.

type Tipo = (typeof ACADEMY_SOLICITUD_TIPOS)[number];

export const ETIQUETA_SOLICITUD: Record<Tipo, string> = {
  consulta: 'Consulta',
  reclamo: 'Reclamo',
  actualizacion: 'Actualización de datos',
  supresion: 'Supresión de datos',
};

const DIAS_HABILES: Record<Tipo, number> = {
  consulta: 10,
  reclamo: 15,
  actualizacion: 15,
  supresion: 15,
};

// Festivos de Colombia (no cuentan como días hábiles).
const FESTIVOS = new Set([
  '2026-01-01',
  '2026-01-12',
  '2026-03-23',
  '2026-04-02',
  '2026-04-03',
  '2026-05-01',
  '2026-05-18',
  '2026-06-08',
  '2026-06-15',
  '2026-06-29',
  '2026-07-20',
  '2026-08-07',
  '2026-08-17',
  '2026-10-12',
  '2026-11-02',
  '2026-11-16',
  '2026-12-08',
  '2026-12-25',
  '2027-01-01',
  '2027-01-11',
  '2027-03-22',
  '2027-03-25',
  '2027-03-26',
  '2027-05-01',
  '2027-05-10',
  '2027-05-31',
  '2027-06-07',
  '2027-07-05',
  '2027-07-20',
  '2027-08-07',
  '2027-08-16',
  '2027-10-18',
  '2027-11-01',
  '2027-11-15',
  '2027-12-08',
  '2027-12-25',
]);

/** Suma días hábiles (sin sábados, domingos ni festivos) a AAAA-MM-DD. */
export function sumarDiasHabiles(desde: string, dias: number): string {
  const d = new Date(`${desde}T12:00:00Z`);
  let faltan = dias;
  while (faltan > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const iso = d.toISOString().slice(0, 10);
    const dia = d.getUTCDay();
    if (dia !== 0 && dia !== 6 && !FESTIVOS.has(iso)) faltan--;
  }
  return d.toISOString().slice(0, 10);
}

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function radicarSolicitud(
  academia: Academia,
  body: Record<string, unknown>,
  ip: string | null
) {
  const texto = (v: unknown, max: number) =>
    typeof v === 'string' ? v.trim().slice(0, max) : '';
  const tipo = ACADEMY_SOLICITUD_TIPOS.find((t) => t === body.tipo);
  if (!tipo) throw new ErrorAcademia('Elige el tipo de solicitud.');
  const nombre = texto(body.nombre, 200);
  const documento = texto(body.documento, 40);
  const email = texto(body.email, 200).toLowerCase();
  const descripcion = texto(body.descripcion, 5000);
  if (nombre.length < 3) throw new ErrorAcademia('Escribe tu nombre completo.');
  if (!documento) throw new ErrorAcademia('Escribe tu número de documento.');
  if (!CORREO_RE.test(email))
    throw new ErrorAcademia('El correo no es válido.');
  if (descripcion.length < 10) {
    throw new ErrorAcademia('Describe tu solicitud (mínimo 10 caracteres).');
  }
  const fechaLimite = sumarDiasHabiles(hoyBogota(), DIAS_HABILES[tipo]);
  const [nueva] = await db
    .insert(academySolicitudesDatos)
    .values({
      academyId: academia.id,
      tipo,
      nombre,
      documento,
      email,
      descripcion,
      fechaLimite,
      ip: ip?.slice(0, 100) ?? null,
    })
    .returning({ id: academySolicitudesDatos.id });
  return { id: nueva!.id, fechaLimite };
}

export async function listarSolicitudes(academyId: number) {
  const filas = await db
    .select()
    .from(academySolicitudesDatos)
    .where(eq(academySolicitudesDatos.academyId, academyId))
    .orderBy(
      asc(academySolicitudesDatos.estado),
      asc(academySolicitudesDatos.fechaLimite)
    );
  return filas.map((f) => ({
    ...f,
    createdAt: f.createdAt.toISOString(),
    respondidaAt: f.respondidaAt?.toISOString() ?? null,
  }));
}

/** La academia responde: se guarda y se envía por correo al titular. */
export async function responderSolicitud(
  academia: Academia,
  id: number,
  actor: string,
  respuesta: unknown
) {
  const texto = typeof respuesta === 'string' ? respuesta.trim() : '';
  if (texto.length < 10) throw new ErrorAcademia('Escribe la respuesta.');
  const [s] = await db
    .select()
    .from(academySolicitudesDatos)
    .where(
      and(
        eq(academySolicitudesDatos.id, id),
        eq(academySolicitudesDatos.academyId, academia.id)
      )
    )
    .limit(1);
  if (!s) throw new ErrorAcademia('Solicitud no encontrada', 404);
  if (s.estado === 'respondida') {
    throw new ErrorAcademia('Esta solicitud ya fue respondida.');
  }
  const correo = await transporteDe(academia);
  await correo.transporte.sendMail({
    from: correo.from,
    replyTo: correo.replyTo,
    to: s.email,
    subject: `${academia.nombre}: respuesta a tu ${ETIQUETA_SOLICITUD[s.tipo].toLowerCase()}`,
    text: `Hola, ${s.nombre}:\n\n${texto}\n\n${academia.nombre}`,
  });
  await db
    .update(academySolicitudesDatos)
    .set({
      estado: 'respondida',
      respuesta: texto.slice(0, 10000),
      respondidaPor: actor,
      respondidaAt: new Date(),
    })
    .where(eq(academySolicitudesDatos.id, id));
  await registrarLog(
    academia.id,
    'Solicitud de datos respondida',
    `#${id} · ${ETIQUETA_SOLICITUD[s.tipo]} de ${s.email}`
  );
}

/**
 * Cron diario: alerta por correo a la academia las solicitudes abiertas a
 * las que les quedan 2 días o menos (una sola vez por solicitud).
 */
export async function alertarSolicitudesPorVencer() {
  const limite = sumarDiasHabiles(hoyBogota(), 2);
  const filas = await db
    .select()
    .from(academySolicitudesDatos)
    .where(
      and(
        eq(academySolicitudesDatos.estado, 'abierta'),
        eq(academySolicitudesDatos.alertaEnviada, false),
        lte(academySolicitudesDatos.fechaLimite, limite)
      )
    )
    .catch(() => []);
  let enviadas = 0;
  for (const s of filas) {
    const academia = await academiaPorId(s.academyId);
    if (!academia) continue;
    const [config, correo] = await Promise.all([
      obtenerConfiguracion(academia.id),
      transporteDe(academia),
    ]);
    const destino = config.contactoEmail || correo.replyTo;
    if (!destino) continue;
    try {
      await correo.transporte.sendMail({
        from: correo.from,
        to: destino,
        subject: `${academia.nombre}: solicitud de datos por vencer (${s.fechaLimite})`,
        text: `La ${ETIQUETA_SOLICITUD[s.tipo].toLowerCase()} de ${s.nombre} (${s.email}) vence el ${s.fechaLimite}. Respóndela en ${urlAcademia(academia.slug, '/dashboard/super-admin/solicitudes-datos')}.`,
      });
      await db
        .update(academySolicitudesDatos)
        .set({ alertaEnviada: true })
        .where(eq(academySolicitudesDatos.id, s.id));
      enviadas++;
    } catch (error) {
      console.error('[SOLICITUDES DATOS] alerta', s.id, error);
    }
  }
  return { porVencer: filas.length, enviadas };
}
