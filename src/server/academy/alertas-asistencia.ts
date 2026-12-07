import { eq } from 'drizzle-orm';

import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import { academyConfiguracion, academyRecordatorios } from '~/server/db/schema';

import { type Academia, academiaPorId } from './academias';
import { obtenerConfiguracion } from './configuracion';
import { transporteDe } from './correo';
import { reporteAcademico } from './reporte-academico';

import 'server-only';

// Alertas de asistencia de las academias (requisito 3.6). Solo para las que
// las activaron en Configuración académica. Cuando un estudiante baja de la
// asistencia mínima en un curso (con al menos 3 sesiones marcadas), se avisa
// una sola vez por curso al contacto de la academia y al acudiente. El envío
// se "reclama" en academy_recordatorios (concepto "asistencia:<curso>") antes
// de enviar, así el cron no lo repite.

export const PREFIJO_ALERTA_ASISTENCIA = 'asistencia:';

const escapar = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!
  );

export interface ResultadoAlertasAsistencia {
  academias: number;
  enviadas: number;
  fallidas: number;
}

export async function enviarAlertasAsistencia(): Promise<ResultadoAlertasAsistencia> {
  const resultado = { academias: 0, enviadas: 0, fallidas: 0 };

  let ids: number[] = [];
  try {
    ids = (
      await db
        .select({ academyId: academyConfiguracion.academyId })
        .from(academyConfiguracion)
        .where(eq(academyConfiguracion.alertasAsistencia, true))
    ).map((f) => f.academyId);
  } catch {
    // SQL pendiente: ninguna academia las tiene activas.
    ids = [];
  }
  const activas = (
    await Promise.all(ids.map((id) => academiaPorId(id)))
  ).filter((a): a is Academia => !!a && a.activa);

  for (const academia of activas) {
    resultado.academias++;
    const [reporte, config, correo] = await Promise.all([
      reporteAcademico(academia.id),
      obtenerConfiguracion(academia.id),
      transporteDe(academia),
    ]);
    const administrativo = config.contactoEmail || correo.replyTo || '';
    const enlace = urlAcademia(
      academia.slug,
      '/dashboard/super-admin/estudiantes/reporte-academico'
    );

    for (const e of reporte.estudiantes) {
      if (!e.activo) continue;
      const destinos = [
        ...new Set([administrativo, e.acudienteEmail].filter(Boolean)),
      ];
      if (!destinos.length) continue;

      for (const c of e.asistenciaCursos) {
        if (c.porcentaje >= reporte.asistenciaMinima) continue;

        const [reclamo] = await db
          .insert(academyRecordatorios)
          .values({
            academyId: academia.id,
            userId: e.userId,
            concepto: `${PREFIJO_ALERTA_ASISTENCIA}${c.courseId}`,
            hito: 0,
            canal: 'correo',
            destino: destinos.join(', '),
            estado: 'enviado',
          })
          .onConflictDoNothing()
          .returning({ id: academyRecordatorios.id });
        if (!reclamo) continue;

        const linea = `${e.nombre} tiene ${c.porcentaje} % de asistencia en ${c.curso}, por debajo del mínimo de ${reporte.asistenciaMinima} %.`;
        const errores: string[] = [];
        // Un correo por destinatario: nadie ve el correo del otro.
        for (const to of destinos) {
          try {
            await correo.transporte.sendMail({
              from: correo.from,
              replyTo: correo.replyTo,
              to,
              subject: `${academia.nombre}: alerta de asistencia de ${e.nombre}`,
              html: `<div style="font-family:sans-serif">
                <p>${escapar(linea)}</p>
                <p>Las excusas no cuentan como inasistencia.</p>
                ${to === administrativo ? `<p><a href="${enlace}">Ver reporte académico</a></p>` : '<p>Si tienes dudas, responde este correo.</p>'}
              </div>`,
              text: `${linea}\nLas excusas no cuentan como inasistencia.`,
            });
          } catch (error) {
            errores.push(
              `${to}: ${error instanceof Error ? error.message : 'Error al enviar'}`
            );
          }
        }
        if (errores.length) {
          resultado.fallidas++;
          await db
            .update(academyRecordatorios)
            .set({
              estado: 'fallido',
              error: errores.join(' | ').slice(0, 500),
            })
            .where(eq(academyRecordatorios.id, reclamo.id));
        } else {
          resultado.enviadas++;
        }
      }
    }
  }
  return resultado;
}
