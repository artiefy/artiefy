'use client';

import { Download } from 'lucide-react';

import { useMarca } from '~/components/marca/MarcaProvider';
import { type HistorialAcademico } from '~/server/academy/historial';

// Hoja de vida académica del estudiante (3.10), lista para imprimir o
// guardar como PDF desde el navegador.

export function HistorialAula({
  nombre,
  email,
  documento,
  historial,
}: {
  nombre: string;
  email: string;
  documento: string | null;
  historial: HistorialAcademico;
}) {
  const marca = useMarca();
  const hoy = new Date().toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const celda = 'border border-[#BBBBBB] px-2 py-1';

  return (
    <main className="mx-auto max-w-4xl px-4 py-10">
      <style>{`@media print {
        body * { visibility: hidden !important; }
        .historial-academia, .historial-academia * { visibility: visible !important; }
        .historial-academia { position: absolute; inset: 0; margin: 0; box-shadow: none; }
      }`}</style>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <h1 className="text-2xl font-bold text-foreground">
          Historial académico
        </h1>
        <button
          type="button"
          onClick={() => window.print()}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-[var(--ac-primario-texto)]"
        >
          <Download className="size-4" /> Descargar PDF
        </button>
      </div>

      <div className="historial-academia bg-[#FFFFFF] p-8 text-sm text-[#111111] shadow-xl">
        <div className="flex items-start justify-between border-b-2 border-[#000000] pb-3">
          {marca.logoUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={marca.logoUrl}
              alt={marca.nombre}
              className="h-12 max-w-[170px] object-contain"
            />
          ) : (
            <span className="text-lg font-black">{marca.nombre}</span>
          )}
          <div className="text-right">
            <p className="text-xs font-semibold uppercase">{marca.nombre}</p>
            <h2 className="text-lg font-bold">HISTORIAL ACADÉMICO</h2>
          </div>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-1">
          <p>
            <strong>Estudiante:</strong> {nombre}
          </p>
          <p>
            <strong>Documento:</strong> {documento ?? '—'}
          </p>
          <p>
            <strong>Correo:</strong> {email}
          </p>
          <p>
            <strong>Fecha de expedición:</strong> {hoy}
          </p>
        </div>

        <h3 className="mt-6 mb-2 font-bold">Cursos</h3>
        {historial.cursos.length === 0 ? (
          <p>Sin cursos registrados.</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#F1F1F1] text-left">
                <th className={celda}>Curso</th>
                <th className={celda}>Avance</th>
                <th className={celda}>Nota final</th>
                <th className={celda}>Constancia</th>
              </tr>
            </thead>
            <tbody>
              {historial.cursos.map((c) => (
                <tr key={c.id}>
                  <td className={celda}>
                    <strong>{c.titulo}</strong>
                    {c.notas.length > 0 && (
                      <ul className="mt-1 text-[11px] text-[#444444]">
                        {c.notas.map((n, i) => (
                          <li key={i}>
                            {n.actividad}
                            {n.porcentaje ? ` (${n.porcentaje}%)` : ''}:{' '}
                            {n.nota}
                          </li>
                        ))}
                      </ul>
                    )}
                  </td>
                  <td className={celda}>{c.avance}%</td>
                  <td className={celda}>{c.notaFinal ?? '—'}</td>
                  <td className={`${celda} font-mono`}>
                    {c.constancia ?? '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <h3 className="mt-6 mb-2 font-bold">Asistencia</h3>
        {historial.asistencia.length === 0 ? (
          <p>Sin grupos registrados.</p>
        ) : (
          <table className="w-full border-collapse text-xs">
            <thead>
              <tr className="bg-[#F1F1F1] text-left">
                <th className={celda}>Grupo</th>
                <th className={celda}>Sesiones</th>
                <th className={celda}>Presente</th>
                <th className={celda}>Tarde</th>
                <th className={celda}>Ausente</th>
                <th className={celda}>Excusa</th>
                <th className={celda}>Asistencia</th>
              </tr>
            </thead>
            <tbody>
              {historial.asistencia.map((a) => (
                <tr key={a.grupo}>
                  <td className={celda}>{a.grupo}</td>
                  <td className={celda}>{a.sesiones}</td>
                  <td className={celda}>{a.presentes}</td>
                  <td className={celda}>{a.tardes}</td>
                  <td className={celda}>{a.ausentes}</td>
                  <td className={celda}>{a.excusas}</td>
                  <td className={celda}>
                    {a.porcentaje != null ? `${a.porcentaje}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        <p className="mt-8 text-center text-[10px] text-[#555555]">
          Las constancias se verifican en la página /verificar de la academia
          con su código.
        </p>
      </div>
    </main>
  );
}
