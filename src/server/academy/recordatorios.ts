import { and, eq, notLike } from 'drizzle-orm';

import { diasEntre, hoyBogota } from '~/lib/academy/cartera-calculo';
import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import { academyConfiguracion, academyRecordatorios } from '~/server/db/schema';
import { sendWhatsAppTemplateStrict } from '~/server/whatsapp/send-message';

import { type Academia, academiaPorId } from './academias';
import { transporteDe } from './correo';
import { obtenerPayu } from './payu';
import { numeroWhatsapp, obtenerWhatsapp } from './recordatorios-whatsapp';
import { reporteCartera } from './reporte-cartera';

import 'server-only';

// Recordatorios automáticos de cobro de las academias (requisito 5.3). Solo
// para academias que los activaron en Configuración académica. Hitos: 3 días
// antes del vencimiento, el día, y a los 1, 5 y 25 días de mora. Canales:
// correo siempre y WhatsApp si la academia lo activó con su plantilla. Cada
// envío se "reclama" insertando su fila (única por cuota, hito y canal) ANTES
// de enviar: si el cron corre dos veces, el segundo no repite nada. Los dos
// llevan el enlace al estado de cuenta, donde está "Pagar ahora" si la
// academia tiene PayU activo.

export const HITOS = [-3, 0, 1, 5, 25] as const;

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const fecha = (f: string) =>
  new Date(`${f}T12:00:00`).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
const escapar = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!
  );

function asunto(academia: Academia, hito: number, concepto: string) {
  if (hito < 0) return `${academia.nombre}: tu ${concepto} vence pronto`;
  if (hito === 0) return `${academia.nombre}: tu ${concepto} vence hoy`;
  return `${academia.nombre}: tu ${concepto} está vencida`;
}

export interface ResultadoRecordatorios {
  academias: number;
  enviados: number;
  fallidos: number;
  porEstado: Record<string, number>;
}

export async function enviarRecordatorios(): Promise<ResultadoRecordatorios> {
  const hoy = hoyBogota();
  const resultado: ResultadoRecordatorios = {
    academias: 0,
    enviados: 0,
    fallidos: 0,
    porEstado: {},
  };

  // Sin la tabla de configuración (SQL pendiente) no hay ninguna activa.
  let ids: number[] = [];
  try {
    ids = (
      await db
        .select({ academyId: academyConfiguracion.academyId })
        .from(academyConfiguracion)
        .where(eq(academyConfiguracion.recordatoriosActivos, true))
    ).map((f) => f.academyId);
  } catch {
    ids = [];
  }
  const activas = (await Promise.all(ids.map((id) => academiaPorId(id))))
    .filter((a): a is Academia => !!a && a.activa)
    .map((academia) => ({ academia }));

  for (const { academia } of activas) {
    resultado.academias++;
    const filas = await reporteCartera(academia.id);
    for (const f of filas) {
      resultado.porEstado[f.estado] = (resultado.porEstado[f.estado] ?? 0) + 1;
    }

    const { transporte, from, replyTo } = await transporteDe(academia);
    const enlace = urlAcademia(
      academia.slug,
      '/dashboard/student/estado-de-cuenta'
    );
    const payu = await obtenerPayu(academia.id);
    const pagoEnLinea = payu.configurado && payu.activo;
    const textoEnlace = pagoEnLinea
      ? 'Ver estado de cuenta y pagar en línea'
      : 'Ver estado de cuenta';
    const whatsapp = await obtenerWhatsapp(academia.id);

    for (const f of filas) {
      if (!f.activo || f.prorrogaHasta) continue;
      const destino = f.emailResponsable;
      const numero =
        whatsapp.activo && whatsapp.plantilla
          ? numeroWhatsapp(f.telefono)
          : null;
      if (!destino && !numero) continue;

      for (const [i, c] of f.cuotas.entries()) {
        const saldo = f.saldosCuotas[i] ?? 0;
        if (!c.programada || saldo <= 0) continue;
        const dias = diasEntre(c.programada, hoy);
        const hito = HITOS.find((h) => h === dias);
        if (hito === undefined) continue;
        const concepto = `Cuota ${i + 1}`;
        const linea =
          hito < 0
            ? `Tu ${concepto} por ${cop(saldo)} vence el ${fecha(c.programada)}.`
            : hito === 0
              ? `Tu ${concepto} por ${cop(saldo)} vence hoy.`
              : `Tu ${concepto} por ${cop(saldo)} venció el ${fecha(c.programada)} (${dias} día${dias === 1 ? '' : 's'} de mora).`;

        if (numero) {
          await enviarWhatsapp({
            academyId: academia.id,
            userId: f.userId,
            concepto,
            hito,
            numero,
            plantilla: whatsapp.plantilla,
            idioma: whatsapp.idioma,
            variables: [f.nombre, `${academia.nombre}: ${linea}`, enlace],
            resultado,
          });
        }
        if (!destino) continue;

        // Reclamo del envío: si ya existe, otro proceso lo hizo.
        const [reclamo] = await db
          .insert(academyRecordatorios)
          .values({
            academyId: academia.id,
            userId: f.userId,
            concepto,
            hito,
            canal: 'correo',
            destino,
            estado: 'enviado',
          })
          .onConflictDoNothing()
          .returning({ id: academyRecordatorios.id });
        if (!reclamo) continue;

        try {
          await transporte.sendMail({
            from,
            replyTo,
            to: destino,
            subject: asunto(academia, hito, concepto),
            html: `<div style="font-family:sans-serif">
              <p>Hola, ${escapar(f.nombre)}:</p>
              <p>${escapar(linea)}</p>
              <p>Saldo total del programa: <strong>${cop(f.saldo)}</strong>.</p>
              <p><a href="${enlace}">${textoEnlace}</a></p>
              <p style="color:#666;font-size:12px">Si ya pagaste, envía tu comprobante a la academia. Si necesitas un acuerdo de pago, respóndenos este correo.</p>
            </div>`,
            text: `Hola, ${f.nombre}:\n${linea}\nSaldo total: ${cop(f.saldo)}.\n${textoEnlace}: ${enlace}`,
          });
          resultado.enviados++;
        } catch (error) {
          resultado.fallidos++;
          await db
            .update(academyRecordatorios)
            .set({
              estado: 'fallido',
              error:
                error instanceof Error
                  ? error.message.slice(0, 500)
                  : 'Error al enviar',
            })
            .where(eq(academyRecordatorios.id, reclamo.id));
        }
      }
    }
  }
  return resultado;
}

/** Envía un recordatorio por WhatsApp, reclamándolo antes (canal 'whatsapp'). */
async function enviarWhatsapp(p: {
  academyId: number;
  userId: string;
  concepto: string;
  hito: number;
  numero: string;
  plantilla: string;
  idioma: string;
  variables: string[];
  resultado: ResultadoRecordatorios;
}) {
  const [reclamo] = await db
    .insert(academyRecordatorios)
    .values({
      academyId: p.academyId,
      userId: p.userId,
      concepto: p.concepto,
      hito: p.hito,
      canal: 'whatsapp',
      destino: p.numero,
      estado: 'enviado',
    })
    .onConflictDoNothing()
    .returning({ id: academyRecordatorios.id });
  if (!reclamo) return;
  try {
    await sendWhatsAppTemplateStrict({
      to: p.numero,
      templateName: p.plantilla,
      languageCode: p.idioma,
      variables: p.variables,
    });
    p.resultado.enviados++;
  } catch (error) {
    p.resultado.fallidos++;
    await db
      .update(academyRecordatorios)
      .set({
        estado: 'fallido',
        error:
          error instanceof Error
            ? error.message.slice(0, 500)
            : 'Error al enviar por WhatsApp',
      })
      .where(eq(academyRecordatorios.id, reclamo.id));
  }
}

/** Recordatorios enviados a un estudiante (historial en su cartera). */
export async function recordatoriosDe(academyId: number, userId: string) {
  return db
    .select({
      concepto: academyRecordatorios.concepto,
      hito: academyRecordatorios.hito,
      canal: academyRecordatorios.canal,
      destino: academyRecordatorios.destino,
      estado: academyRecordatorios.estado,
      createdAt: academyRecordatorios.createdAt,
    })
    .from(academyRecordatorios)
    .where(
      and(
        eq(academyRecordatorios.academyId, academyId),
        eq(academyRecordatorios.userId, userId),
        // Las alertas de asistencia no son de cobro.
        notLike(academyRecordatorios.concepto, 'asistencia:%')
      )
    )
    .catch(() => []);
}
