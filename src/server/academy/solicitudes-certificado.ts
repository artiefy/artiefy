import { and, desc, eq, inArray } from 'drizzle-orm';

import { calcularCartera, hoyBogota } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import {
  academySolicitudesCertificado,
  academyUsers,
} from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { carteraEstudiante } from './cartera';
import { obtenerConfiguracion } from './configuracion';
import { transporteDe } from './correo';
import { registrarLog } from './logs';
import { sumarDiasHabiles } from './solicitudes-datos';

import 'server-only';

// Solicitudes de certificado (requisito 7.1). Los certificados, notas e
// historial nunca se bloquean solo por mora. Si quien pide un certificado
// tiene deuda, la solicitud queda registrada, se avisa a Finanzas y se le
// ofrece pedir un acuerdo de pago; la decisión final es de la academia y
// queda registrada con su nota. Plazo de respuesta: 5 días hábiles.

export const TIPOS_CERTIFICADO = [
  'Certificado de estudios',
  'Certificado de notas',
  'Certificado de asistencia',
  'Otro',
] as const;

const DIAS_RESPUESTA = 5;

export async function solicitudesDeEstudiante(
  academyId: number,
  userId: string
) {
  const filas = await db
    .select()
    .from(academySolicitudesCertificado)
    .where(
      and(
        eq(academySolicitudesCertificado.academyId, academyId),
        eq(academySolicitudesCertificado.userId, userId)
      )
    )
    .orderBy(desc(academySolicitudesCertificado.createdAt))
    .catch(() => []);
  return filas.map((f) => ({
    ...f,
    createdAt: f.createdAt.toISOString(),
    decididoAt: f.decididoAt?.toISOString() ?? null,
  }));
}

export async function solicitarCertificado(
  academia: Academia,
  userId: string,
  body: Record<string, unknown>
) {
  const tipo = TIPOS_CERTIFICADO.find((t) => t === body.tipo);
  if (!tipo) throw new ErrorAcademia('Elige el tipo de certificado.');
  const comentario =
    typeof body.comentario === 'string' && body.comentario.trim()
      ? body.comentario.trim().slice(0, 1000)
      : null;
  const quiereAcuerdo = body.quiereAcuerdo === true;

  const cartera = await carteraEstudiante(academia.id, userId);
  const resumen = calcularCartera({
    valorPrograma: cartera.valorNeto,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.estudiante.fechaInicio,
    programadas: cartera.programadas,
    pagos: cartera.pagos,
    fechaRetiro: cartera.retiro?.fecha,
    plan: cartera.plan,
    acuerdo: cartera.acuerdo,
  });
  const conDeuda = resumen.vencido > 0;
  const fechaLimite = sumarDiasHabiles(hoyBogota(), DIAS_RESPUESTA);

  const [nueva] = await db
    .insert(academySolicitudesCertificado)
    .values({
      academyId: academia.id,
      userId,
      tipo,
      comentario,
      conDeuda,
      vencido: resumen.vencido,
      quiereAcuerdo: conDeuda && quiereAcuerdo,
      fechaLimite,
    })
    .returning({ id: academySolicitudesCertificado.id });

  // Aviso a Finanzas (contacto de la academia o correo de respuesta).
  try {
    const [config, correo] = await Promise.all([
      obtenerConfiguracion(academia.id),
      transporteDe(academia),
    ]);
    const destino = config.contactoEmail || correo.replyTo;
    if (destino) {
      await correo.transporte.sendMail({
        from: correo.from,
        to: destino,
        subject: `${academia.nombre}: solicitud de ${tipo.toLowerCase()}${conDeuda ? ' (con deuda)' : ''}`,
        text: [
          `${cartera.estudiante.nombre} (${cartera.estudiante.email}) pidió: ${tipo}.`,
          comentario ? `Comentario: ${comentario}` : '',
          conDeuda
            ? `Tiene $${resumen.vencido.toLocaleString('es-CO')} vencidos.${quiereAcuerdo ? ' Pidió un acuerdo de pago.' : ''}`
            : 'Está al día.',
          `Responder antes del ${fechaLimite}.`,
        ]
          .filter(Boolean)
          .join('\n'),
      });
    }
  } catch (error) {
    console.error('[CERTIFICADOS] aviso a Finanzas', error);
  }
  await registrarLog(
    academia.id,
    'Solicitud de certificado',
    `#${nueva!.id} ${tipo} · ${cartera.estudiante.email}${conDeuda ? ` · con deuda $${resumen.vencido}` : ''}`
  );
  return { id: nueva!.id, conDeuda, vencido: resumen.vencido, fechaLimite };
}

export async function listarSolicitudesCertificado(academyId: number) {
  const filas = await db
    .select({
      s: academySolicitudesCertificado,
      nombre: academyUsers.name,
      email: academyUsers.email,
    })
    .from(academySolicitudesCertificado)
    .leftJoin(
      academyUsers,
      and(
        eq(academyUsers.userId, academySolicitudesCertificado.userId),
        eq(academyUsers.academyId, academyId)
      )
    )
    .where(eq(academySolicitudesCertificado.academyId, academyId))
    .orderBy(desc(academySolicitudesCertificado.createdAt));
  return filas.map(({ s, nombre, email }) => ({
    ...s,
    estudiante: nombre ?? email ?? s.userId,
    email,
    createdAt: s.createdAt.toISOString(),
    decididoAt: s.decididoAt?.toISOString() ?? null,
  }));
}

/** Decisión de la academia (queda registrada y se avisa al estudiante). */
export async function decidirSolicitudCertificado(
  academia: Academia,
  id: number,
  actor: string,
  body: Record<string, unknown>
) {
  const estado =
    body.estado === 'aprobada'
      ? 'aprobada'
      : body.estado === 'negada'
        ? 'negada'
        : null;
  if (!estado) throw new ErrorAcademia('Elige aprobar o negar.');
  const nota = typeof body.nota === 'string' ? body.nota.trim() : '';
  if (nota.length < 5)
    throw new ErrorAcademia('Escribe la nota de la decisión.');
  const [s] = await db
    .update(academySolicitudesCertificado)
    .set({
      estado,
      decisionNota: nota.slice(0, 1000),
      decididoPor: actor,
      decididoAt: new Date(),
    })
    .where(
      and(
        eq(academySolicitudesCertificado.id, id),
        eq(academySolicitudesCertificado.academyId, academia.id),
        inArray(academySolicitudesCertificado.estado, ['pendiente'])
      )
    )
    .returning();
  if (!s) throw new ErrorAcademia('La solicitud no existe o ya se decidió.');
  const [cuenta] = await db
    .select({ email: academyUsers.email, name: academyUsers.name })
    .from(academyUsers)
    .where(
      and(
        eq(academyUsers.academyId, academia.id),
        eq(academyUsers.userId, s.userId)
      )
    )
    .limit(1);
  if (cuenta?.email) {
    try {
      const correo = await transporteDe(academia);
      await correo.transporte.sendMail({
        from: correo.from,
        replyTo: correo.replyTo,
        to: cuenta.email,
        subject: `${academia.nombre}: tu solicitud de ${s.tipo.toLowerCase()}`,
        text: `Hola, ${cuenta.name ?? ''}:\n\nTu solicitud de ${s.tipo.toLowerCase()} fue ${estado}.\n${nota}\n\n${academia.nombre}`,
      });
    } catch (error) {
      console.error('[CERTIFICADOS] aviso al estudiante', error);
    }
  }
  await registrarLog(
    academia.id,
    `Solicitud de certificado ${estado}`,
    `#${id} · ${s.tipo} · ${nota.slice(0, 200)}`
  );
}
