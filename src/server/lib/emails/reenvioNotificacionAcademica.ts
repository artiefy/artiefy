/**
 * Historial y reenvío del correo "Nueva matrícula/compra" a Secretaría
 * Académica (tabla `email_logs`, tipo `academic_notification`).
 *
 * Entre el 20 nov 2025 y el despliegue del 6 dic 2026 ese correo salió sin
 * contenido (la plantilla había quedado vacía). Esos envíos se marcan como
 * "vacío" y se pueden reenviar armando el correo con los datos actuales de la
 * ficha del estudiante en `users`. Cada reenvío se registra en `email_logs`
 * con `metadata.reenvioDe` = id del envío original.
 */

import { and, desc, eq, gte, inArray, lt, sql } from 'drizzle-orm';
import nodemailer from 'nodemailer';

import { env } from '~/env';
import { db } from '~/server/db';
import { emailLogs, users } from '~/server/db/schema';
import {
  type AcademicNotifyPayload,
  construirNotificacionAcademica,
} from '~/server/lib/emails/notificacionAcademica';

export const CORREO_SECRETARIA = 'secretariaacademica@ciadet.co';
const MAIL_FROM = 'direcciongeneral@artiefy.com';

// Commit 3f473490 (20 nov 2025 06:33 -05) dejó la plantilla vacía; el
// despliegue de b2649c9d (6 dic 2026) la restauró. Margen de 30 min sobre la
// creación de ese despliegue: un reenvío de más es inofensivo, uno de menos no.
const VACIO_DESDE = new Date('2025-11-20T11:33:00Z');
const VACIO_HASTA = new Date('2026-12-06T16:50:00Z');

export function salioVacio(fecha: Date) {
  return fecha >= VACIO_DESDE && fecha < VACIO_HASTA;
}

interface MetadataNotificacion {
  studentName?: string;
  studentEmail?: string;
  programa?: string;
  comercial?: string;
  reenvioDe?: number;
}

export interface NotificacionListada {
  id: number;
  createdAt: string;
  estudiante: string;
  correoEstudiante: string;
  programa: string;
  estado: 'success' | 'failed';
  vacio: boolean;
  reenviadoEn: string | null;
}

const esOriginal = sql`(${emailLogs.metadata} ->> 'reenvioDe') is null`;

export async function listarNotificaciones(opciones: {
  q?: string;
  soloVacios?: boolean;
  // Fechas AAAA-MM-DD en hora de Colombia, ambas incluidas.
  desde?: string;
  hasta?: string;
}): Promise<NotificacionListada[]> {
  const filtros = [
    eq(emailLogs.emailType, 'academic_notification'),
    esOriginal,
  ];
  const q = opciones.q?.trim();
  if (q) {
    const patron = `%${q}%`;
    filtros.push(
      sql`(${emailLogs.metadata} ->> 'studentName' ilike ${patron} or ${emailLogs.metadata} ->> 'studentEmail' ilike ${patron} or ${emailLogs.metadata} ->> 'programa' ilike ${patron})`
    );
  }
  if (opciones.soloVacios) {
    filtros.push(
      eq(emailLogs.status, 'success'),
      gte(emailLogs.createdAt, VACIO_DESDE),
      lt(emailLogs.createdAt, VACIO_HASTA)
    );
  }

  const dia = /^\d{4}-\d{2}-\d{2}$/;
  if (opciones.desde && dia.test(opciones.desde)) {
    filtros.push(
      gte(emailLogs.createdAt, new Date(`${opciones.desde}T00:00:00-05:00`))
    );
  }
  if (opciones.hasta && dia.test(opciones.hasta)) {
    const fin = new Date(`${opciones.hasta}T00:00:00-05:00`);
    fin.setUTCDate(fin.getUTCDate() + 1);
    filtros.push(lt(emailLogs.createdAt, fin));
  }

  const filas = await db
    .select({
      id: emailLogs.id,
      createdAt: emailLogs.createdAt,
      status: emailLogs.status,
      metadata: emailLogs.metadata,
    })
    .from(emailLogs)
    .where(and(...filtros))
    .orderBy(desc(emailLogs.createdAt))
    .limit(300);

  const ids = filas.map((f) => f.id);
  const reenvios = ids.length
    ? await db
        .select({
          reenvioDe: sql<string>`${emailLogs.metadata} ->> 'reenvioDe'`,
          createdAt: emailLogs.createdAt,
        })
        .from(emailLogs)
        .where(
          and(
            eq(emailLogs.emailType, 'academic_notification'),
            eq(emailLogs.status, 'success'),
            inArray(
              sql`(${emailLogs.metadata} ->> 'reenvioDe')`,
              ids.map(String)
            )
          )
        )
    : [];
  const ultimoReenvio = new Map<number, Date>();
  for (const r of reenvios) {
    const id = Number(r.reenvioDe);
    const previo = ultimoReenvio.get(id);
    if (!previo || r.createdAt > previo) ultimoReenvio.set(id, r.createdAt);
  }

  return filas.map((f) => {
    const meta = (f.metadata ?? {}) as MetadataNotificacion;
    return {
      id: f.id,
      createdAt: f.createdAt.toISOString(),
      estudiante: meta.studentName ?? '',
      correoEstudiante: meta.studentEmail ?? '',
      programa: meta.programa ?? '',
      estado: f.status,
      vacio: f.status === 'success' && salioVacio(f.createdAt),
      reenviadoEn: ultimoReenvio.get(f.id)?.toISOString() ?? null,
    };
  });
}

const urlDocumento = (key: string | null) =>
  key
    ? `${env.NEXT_PUBLIC_AWS_S3_URL.replace(/\/+$/, '')}/${key.replace(/^\/+/, '')}`
    : null;

// Arma el reenvío de un envío original. null si el log no existe, no es de
// este tipo o el estudiante ya no está en `users`.
export async function armarReenvio(logId: number) {
  const [log] = await db
    .select()
    .from(emailLogs)
    .where(
      and(
        eq(emailLogs.id, logId),
        eq(emailLogs.emailType, 'academic_notification'),
        esOriginal
      )
    )
    .limit(1);
  if (!log) return null;

  const meta = (log.metadata ?? {}) as MetadataNotificacion;
  const correo = meta.studentEmail?.trim().toLowerCase();
  if (!correo) return null;

  const [u] = await db
    .select()
    .from(users)
    .where(sql`lower(${users.email}) = ${correo}`)
    .orderBy(desc(users.updatedAt))
    .limit(1);
  if (!u) return null;

  const payload: AcademicNotifyPayload = {
    studentName: u.name ?? meta.studentName ?? '',
    studentEmail: u.email,
    identificacionTipo: u.identificacionTipo ?? '',
    identificacionNumero: u.identificacionNumero ?? '',
    telefono: u.phone ?? '',
    pais: u.country ?? '',
    ciudad: u.city ?? '',
    direccion: u.address ?? '',
    nivelEducacion: u.nivelEducacion ?? '',
    programa: meta.programa ?? u.programa ?? '',
    fechaInicio: u.fechaInicio ?? '',
    sede: u.sede ?? '',
    horario: u.horario ?? '',
    modalidad: u.modalidad ?? '',
    numeroCuotas: u.numeroCuotas ?? '',
    pagoInscripcion: u.pagoInscripcion ?? '',
    pagoCuota1: u.pagoCuota1 ?? '',
    comercial: meta.comercial ?? u.comercial ?? '',
    idDocUrl: urlDocumento(u.idDocKey),
    utilityBillUrl: urlDocumento(u.utilityBillKey),
    diplomaUrl: urlDocumento(u.diplomaKey),
    pagareUrl: urlDocumento(u.pagareKey),
    comprobanteInscripcionUrl: null,
  };

  const base = construirNotificacionAcademica(payload);
  const fecha = log.createdAt.toLocaleDateString('es-CO', {
    timeZone: 'America/Bogota',
  });
  const aviso = `<p style="max-width:680px;margin:24px auto 0;padding:10px 14px;background:#fff7e6;border:1px solid #f5c26b;border-radius:8px;font-family:sans-serif;color:#7a4b00;">Reenvío de la inscripción del ${fecha}. Los datos son los que tiene hoy la ficha del estudiante en Artiefy.</p>`;

  return {
    log,
    payload,
    subject: `[Reenvío] ${base.subject}`,
    html: aviso + base.html,
    text: `Reenvío de la inscripción del ${fecha}.\n${base.text}`,
  };
}

const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: { user: MAIL_FROM, pass: env.PASS },
});

export async function reenviarNotificacion(logId: number, userId: string) {
  const correo = await armarReenvio(logId);
  if (!correo) {
    return { id: logId, ok: false, error: 'No se encontró el estudiante' };
  }

  const metadata = {
    reenvioDe: logId,
    reenviadoPor: userId,
    studentName: correo.payload.studentName,
    studentEmail: correo.payload.studentEmail,
    programa: correo.payload.programa,
  };

  try {
    await transporter.sendMail({
      from: `"Artiefy – Notificaciones" <${MAIL_FROM}>`,
      to: CORREO_SECRETARIA,
      subject: correo.subject,
      html: correo.html,
      text: correo.text,
      replyTo: MAIL_FROM,
    });
  } catch (error) {
    const mensaje = error instanceof Error ? error.message : 'Error al enviar';
    await db
      .insert(emailLogs)
      .values({
        email: CORREO_SECRETARIA,
        emailType: 'academic_notification',
        subject: correo.subject,
        status: 'failed',
        errorMessage: mensaje,
        recipientName: 'Secretaría Académica',
        metadata,
      })
      .catch((e: unknown) => console.error('[REENVIO] log fallido:', e));
    return { id: logId, ok: false, error: mensaje };
  }

  await db
    .insert(emailLogs)
    .values({
      email: CORREO_SECRETARIA,
      emailType: 'academic_notification',
      subject: correo.subject,
      status: 'success',
      recipientName: 'Secretaría Académica',
      metadata,
    })
    .catch((e: unknown) => console.error('[REENVIO] log exitoso:', e));
  return { id: logId, ok: true as const };
}
