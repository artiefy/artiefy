import { jsPDF } from 'jspdf';

import type { AceptacionPlan } from './plan-aceptacion';

import 'server-only';

// PDF del acuerdo de plan de pago aceptado (4.3): datos del estudiante, quién
// aceptó, cuándo y desde qué IP, los términos con su versión y el cronograma
// completo tal como se aceptó.

const cop = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;
const fechaLarga = (f: string) =>
  f
    ? new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })
    : '—';

export function pdfAcuerdoPlan({
  academia,
  estudiante,
  aceptacion,
}: {
  academia: string;
  estudiante: {
    nombre: string;
    email: string;
    documento: string | null;
    programa: string | null;
  };
  aceptacion: AceptacionPlan;
}): ArrayBuffer {
  const doc = new jsPDF({ unit: 'mm', format: 'letter' });
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const margen = 18;
  const util = ancho - margen * 2;
  let y = margen;

  const saltoSiHaceFalta = (necesario: number) => {
    if (y + necesario > alto - margen) {
      doc.addPage();
      y = margen;
    }
  };
  const parrafo = (texto: string, tam = 10, estilo = 'normal') => {
    doc.setFont('helvetica', estilo);
    doc.setFontSize(tam);
    const lineas = doc.splitTextToSize(texto, util) as string[];
    for (const l of lineas) {
      saltoSiHaceFalta(tam * 0.5);
      doc.text(l, margen, y);
      y += tam * 0.45;
    }
  };
  const fila = (etiqueta: string, valor: string) => {
    saltoSiHaceFalta(6);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(etiqueta, margen, y);
    doc.setFont('helvetica', 'normal');
    const lineas = doc.splitTextToSize(valor, util - 50) as string[];
    doc.text(lineas, margen + 50, y);
    y += Math.max(lineas.length, 1) * 4.5 + 1;
  };

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text(academia, margen, y);
  y += 8;
  doc.setFontSize(13);
  doc.text('Acuerdo de plan de pago aceptado', margen, y);
  y += 4;
  doc.setDrawColor(180);
  doc.line(margen, y, ancho - margen, y);
  y += 7;

  fila('Estudiante', estudiante.nombre);
  if (estudiante.documento) fila('Documento', estudiante.documento);
  fila('Correo', estudiante.email);
  if (estudiante.programa) fila('Programa', estudiante.programa);
  fila('Valor total', cop(aceptacion.valorTotal));
  y += 3;

  const fechaHora = aceptacion.createdAt.toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'long',
    timeStyle: 'medium',
  });
  fila(
    'Aceptado por',
    aceptacion.aceptadoPor === 'acudiente'
      ? `${aceptacion.nombre} (acudiente)`
      : `${aceptacion.nombre} (estudiante)`
  );
  if (aceptacion.documento)
    fila('Documento de quien acepta', aceptacion.documento);
  fila('Fecha y hora', `${fechaHora} (hora de Colombia)`);
  fila('Dirección IP', aceptacion.ip ?? 'No registrada');
  if (aceptacion.userAgent) fila('Navegador', aceptacion.userAgent);
  fila('Versión de los términos', aceptacion.version);
  fila('N.º de aceptación', String(aceptacion.id));
  y += 4;

  saltoSiHaceFalta(12);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text('Cronograma aceptado', margen, y);
  y += 6;

  const cols = [margen, margen + 60, ancho - margen];
  const encabezado = () => {
    doc.setFillColor(235, 235, 235);
    doc.rect(margen, y - 4.5, util, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Cuota', cols[0]! + 2, y);
    doc.text('Vence', cols[1]!, y);
    doc.text('Valor', cols[2]! - 2, y, { align: 'right' });
    y += 7;
  };
  encabezado();
  doc.setFont('helvetica', 'normal');
  for (const c of aceptacion.cronograma) {
    if (y + 7 > alto - margen) {
      doc.addPage();
      y = margen + 5;
      encabezado();
      doc.setFont('helvetica', 'normal');
    }
    doc.text(c.concepto, cols[0]! + 2, y);
    doc.text(fechaLarga(c.fecha), cols[1]!, y);
    doc.text(cop(c.valor), cols[2]! - 2, y, { align: 'right' });
    doc.setDrawColor(225);
    doc.line(margen, y + 2, ancho - margen, y + 2);
    y += 6.5;
  }
  doc.setFont('helvetica', 'bold');
  doc.text('Total', cols[0]! + 2, y);
  doc.text(
    cop(aceptacion.cronograma.reduce((t, c) => t + c.valor, 0)),
    cols[2]! - 2,
    y,
    { align: 'right' }
  );
  y += 10;

  saltoSiHaceFalta(12);
  doc.setFontSize(12);
  doc.text('Términos aceptados', margen, y);
  y += 6;
  for (const p of aceptacion.terminos.split('\n\n')) {
    parrafo(p);
    y += 2;
  }

  const paginas = doc.getNumberOfPages();
  for (let i = 1; i <= paginas; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(120);
    doc.text(
      `Aceptación en línea n.º ${aceptacion.id} · Página ${i} de ${paginas}`,
      ancho / 2,
      alto - 8,
      { align: 'center' }
    );
    doc.setTextColor(0);
  }

  return doc.output('arraybuffer');
}
