/**
 * Correo "Nueva matrícula/compra" que recibe Secretaría Académica cuando se
 * envía el formulario de inscripción. Lo usan la ruta
 * `api/super-admin/form-inscription` y el reenvío desde
 * `dashboard/super-admin/correos-secretaria`.
 */

export interface AcademicNotifyPayload {
  studentName: string;
  studentEmail: string;
  identificacionTipo: string;
  identificacionNumero: string;
  telefono: string;
  pais: string;
  ciudad: string;
  direccion: string;
  nivelEducacion: string;

  programa: string;
  fechaInicio: string;
  sede: string;
  horario: string;
  modalidad: string;
  numeroCuotas: string;
  pagoInscripcion: string;
  pagoCuota1: string;
  comercial?: string;

  // Links opcionales a S3 (si existen)
  idDocUrl?: string | null;
  utilityBillUrl?: string | null;
  diplomaUrl?: string | null;
  pagareUrl?: string | null;
  comprobanteInscripcionUrl?: string | null;
}

// Filas de la tabla del correo a Secretaría Académica. Los valores vienen
// del formulario, así que se escapan antes de meterlos en el HTML.
function escaparHtml(valor: string) {
  return valor
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function celdaCorreo(label: string, contenidoHtml: string) {
  return `
    <tr>
      <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#555;"><strong>${label}</strong></td>
      <td style="padding:8px 12px;border-bottom:1px solid #eee;color:#111;">${contenidoHtml || '-'}</td>
    </tr>
  `;
}

function filaCorreo(label: string, valor?: string | null) {
  return celdaCorreo(label, escaparHtml((valor ?? '').trim()));
}

function filaEnlaceCorreo(label: string, url?: string | null) {
  const enlace = url && /^https:\/\//i.test(url) ? url : '';
  return celdaCorreo(
    label,
    enlace
      ? `<a href="${escaparHtml(enlace)}" target="_blank" rel="noopener noreferrer">Ver documento</a>`
      : ''
  );
}

export function construirNotificacionAcademica(p: AcademicNotifyPayload) {
  const subject = `Nueva matrícula/compra – ${p.studentName} – ${p.programa}`;

  const html = `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f6f9fc;padding:0;margin:0;">
    <tr><td>
      <div style="max-width:680px;margin:32px auto;background:#ffffff;border:1px solid #eaeaea;border-radius:10px;overflow:hidden;">
        <div style="background:#0B132B;color:#fff;padding:20px 24px;">
          <h1 style="margin:0;font-size:20px;line-height:1.2;">Artiefy · Secretaría Académica</h1>
          <p style="margin:6px 0 0;font-size:14px;color:#cfe8ff;">Notificación de matrícula / compra</p>
        </div>
        <div style="padding:20px 24px;">
          <p style="margin:0 0 12px;color:#111;">Hola equipo de Secretaría Académica,</p>
          <p style="margin:0 0 18px;color:#333;">Se ha registrado una nueva matrícula/compra. A continuación el resumen:</p>

          <h3 style="margin:0 0 8px;color:#0B132B;">Datos del estudiante</h3>
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:16px;">
            ${filaCorreo('Nombre completo', p.studentName)}
            ${filaCorreo('Email', p.studentEmail)}
            ${filaCorreo('Identificación', `${p.identificacionTipo} · ${p.identificacionNumero}`)}
            ${filaCorreo('Teléfono', p.telefono)}
            ${filaCorreo('Dirección', p.direccion)}
            ${filaCorreo('Ciudad / País', `${p.ciudad} / ${p.pais}`)}
            ${filaCorreo('Nivel de educación', p.nivelEducacion)}
          </table>

          <h3 style="margin:0 0 8px;color:#0B132B;">Detalle de matrícula / compra</h3>
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:16px;">
            ${filaCorreo('Programa / Curso', p.programa)}
            ${filaCorreo('Fecha de inicio', p.fechaInicio)}
            ${filaCorreo('Sede', p.sede)}
            ${filaCorreo('Horario', p.horario)}
            ${filaCorreo('Modalidad', p.modalidad)}
            ${filaCorreo('Número de cuotas', p.numeroCuotas)}
            ${filaCorreo('Pago inscripción', p.pagoInscripcion)}
            ${filaCorreo('Pago primera cuota', p.pagoCuota1)}
            ${filaCorreo('Asesor comercial', p.comercial)}
          </table>

          <h3 style="margin:0 0 8px;color:#0B132B;">Documentos adjuntos (enlaces)</h3>
          <table width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-bottom:16px;">
            ${filaEnlaceCorreo('Documento de identidad', p.idDocUrl)}
            ${filaEnlaceCorreo('Recibo de servicio', p.utilityBillUrl)}
            ${filaEnlaceCorreo('Acta / Diploma', p.diplomaUrl)}
            ${filaEnlaceCorreo('Pagaré', p.pagareUrl)}
            ${filaEnlaceCorreo('Comprobante de inscripción', p.comprobanteInscripcionUrl)}
          </table>

          <p style="margin:12px 0 0;color:#666;font-size:12px;">
            *Este correo es informativo y fue generado automáticamente por Artiefy.
          </p>
        </div>
      </div>
    </td></tr>
  </table>
  `;

  const text = `
Artiefy · Secretaría Académica – Notificación de matrícula/compra

[Datos del estudiante]
- Nombre completo: ${p.studentName}
- Email: ${p.studentEmail}
- Identificación: ${p.identificacionTipo} · ${p.identificacionNumero}
- Teléfono: ${p.telefono}
- Dirección: ${p.direccion}
- Ciudad / País: ${p.ciudad} / ${p.pais}
- Nivel de educación: ${p.nivelEducacion}

[Detalle de matrícula / compra]
- Programa / Curso: ${p.programa}
- Fecha de inicio: ${p.fechaInicio}
- Sede: ${p.sede}
- Horario: ${p.horario}
- Modalidad: ${p.modalidad}
- Número de cuotas: ${p.numeroCuotas}
- Pago inscripción: ${p.pagoInscripcion}
- Pago primera cuota: ${p.pagoCuota1}
- Asesor comercial: ${p.comercial ?? '-'}

[Documentos]
- Documento de identidad: ${p.idDocUrl ?? '-'}
- Recibo de servicio: ${p.utilityBillUrl ?? '-'}
- Acta / Diploma: ${p.diplomaUrl ?? '-'}
- Pagaré: ${p.pagareUrl ?? '-'}
- Comprobante de inscripción: ${p.comprobanteInscripcionUrl ?? '-'}

Este correo fue generado automáticamente por Artiefy.
  `;

  return { subject, html, text };
}
