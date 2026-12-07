'use client';

import { useState } from 'react';

import { AlertTriangle, Download, Loader2, Search } from 'lucide-react';
import useSWR from 'swr';
import * as XLSX from 'xlsx';

import { type ReporteAcademico } from '~/server/academy/reporte-academico';

// Estudiantes › Reporte académico (requisito 8.3): en una sola vista los
// estudiantes en riesgo (baja asistencia o notas bajo el mínimo), y el
// rendimiento por curso y por educador y la deserción por periodo.

type Pestana = 'riesgo' | 'cursos' | 'educadores' | 'desercion';

const PESTANAS: { id: Pestana; texto: string }[] = [
  { id: 'riesgo', texto: 'Estudiantes en riesgo' },
  { id: 'cursos', texto: 'Por curso' },
  { id: 'educadores', texto: 'Por educador' },
  { id: 'desercion', texto: 'Deserción por periodo' },
];

const pct = (n: number | null) => (n == null ? '—' : `${n} %`);
const nota = (n: number | null) =>
  n == null ? '—' : n.toLocaleString('es-CO', { maximumFractionDigits: 2 });

const th = 'px-3 py-2.5';
const td = 'px-3 py-2';

export function ReporteAcademicoAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/estudiantes/reporte-academico`;
  const { data, error, isLoading } = useSWR(api, async (u: string) => {
    const res = await fetch(u);
    const j = (await res.json().catch(() => ({}))) as ReporteAcademico & {
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar el reporte');
    return j;
  });
  const [pestana, setPestana] = useState<Pestana>('riesgo');
  const [q, setQ] = useState('');
  const [soloRiesgo, setSoloRiesgo] = useState(true);

  if (isLoading) {
    return <Loader2 className="m-10 size-6 animate-spin text-white/50" />;
  }
  if (error || !data) {
    return (
      <p className="m-6 rounded-lg bg-red-500/10 px-3 py-2 text-sm text-red-300">
        {(error as Error | undefined)?.message ?? 'No se pudo cargar'}
      </p>
    );
  }

  const enRiesgo = data.estudiantes.filter((e) => e.motivos.length > 0);
  const t = q.trim().toLowerCase();
  const visibles = (soloRiesgo ? enRiesgo : data.estudiantes).filter(
    (e) =>
      !t ||
      e.nombre.toLowerCase().includes(t) ||
      e.email.toLowerCase().includes(t)
  );

  const exportar = () => {
    const libro = XLSX.utils.book_new();
    const hoja = (filas: Record<string, unknown>[], nombre: string) =>
      XLSX.utils.book_append_sheet(
        libro,
        XLSX.utils.json_to_sheet(filas),
        nombre
      );
    hoja(
      data.estudiantes.map((e) => ({
        Estudiante: e.nombre,
        Correo: e.email,
        Acudiente: e.acudiente,
        Activo: e.activo ? 'Sí' : 'No',
        Cursos: e.cursos,
        'Asistencia %': e.asistencia ?? '',
        Ausencias: e.ausencias,
        'Nota promedio': e.notaPromedio ?? '',
        'Cursos bajo la mínima': e.bajoNota
          .map((b) => `${b.curso} (${b.nota})`)
          .join('; '),
        Riesgo: e.motivos.join(', '),
      })),
      'Estudiantes'
    );
    hoja(
      data.cursos.map((c) => ({
        Curso: c.titulo,
        Educador: c.educador,
        Inscritos: c.inscritos,
        Completados: c.completados,
        'Nota promedio': c.notaPromedio ?? '',
        Aprobados: c.aprobados,
        Reprobados: c.reprobados,
        'Asistencia %': c.asistencia ?? '',
      })),
      'Cursos'
    );
    hoja(
      data.educadores.map((e) => ({
        Educador: e.educador,
        Cursos: e.cursos,
        Estudiantes: e.estudiantes,
        'Nota promedio': e.notaPromedio ?? '',
        'Asistencia %': e.asistencia ?? '',
      })),
      'Educadores'
    );
    hoja(
      data.desercion.map((d) => ({
        Periodo: d.periodo,
        Matriculados: d.matriculados,
        Retirados: d.retirados,
        'Deserción %': d.porcentaje,
      })),
      'Deserción'
    );
    XLSX.writeFile(
      libro,
      `reporte-academico-${slug}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const porAsistencia = enRiesgo.filter((e) =>
    e.motivos.includes('asistencia')
  ).length;
  const porNotas = enRiesgo.filter((e) => e.motivos.includes('notas')).length;

  return (
    <div className="space-y-4 text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ac-primario)]">
            Reporte académico
          </h1>
          <p className="text-sm text-white/60">
            Asistencia mínima {data.asistenciaMinima} % · nota mínima{' '}
            {nota(data.notaMinima)}. Se cambian en Configuración académica.
          </p>
        </div>
        <button
          type="button"
          onClick={exportar}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)]"
        >
          <Download className="size-4" /> Exportar a Excel
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Estudiantes', data.estudiantes.length, 'text-white'],
          ['En riesgo', enRiesgo.length, 'text-red-400'],
          ['Por asistencia', porAsistencia, 'text-orange-400'],
          ['Por notas', porNotas, 'text-amber-400'],
        ].map(([texto, valor, clase]) => (
          <div
            key={texto}
            className="rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-3"
          >
            <p className="text-xs text-white/60 uppercase">{texto}</p>
            <p className={`text-2xl font-bold ${clase}`}>{valor}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-2" role="tablist">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            type="button"
            role="tab"
            aria-selected={pestana === p.id}
            onClick={() => setPestana(p.id)}
            className={`h-9 rounded-full px-4 text-sm font-semibold transition-colors ${
              pestana === p.id
                ? 'bg-[var(--ac-primario)] text-[var(--ac-primario-texto)]'
                : 'bg-[var(--ac-superficie)] text-white hover:bg-white/10'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      {pestana === 'riesgo' && (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative min-w-[220px] flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-white/40" />
              <input
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="Buscar por nombre o correo…"
                className="h-9 w-full rounded-lg border border-[var(--ac-borde)] bg-[var(--ac-superficie)] pr-2.5 pl-8 text-sm text-white focus:border-[var(--ac-primario)] focus:outline-none"
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-white/80">
              <input
                type="checkbox"
                className="size-4"
                checked={soloRiesgo}
                onChange={(e) => setSoloRiesgo(e.target.checked)}
              />
              Solo en riesgo
            </label>
          </div>
          <Tabla
            cabeza={[
              'Estudiante',
              'Acudiente',
              'Cursos',
              'Asistencia',
              'Nota promedio',
              'Bajo la nota mínima',
              'Riesgo',
            ]}
            vacio={
              soloRiesgo
                ? 'Ningún estudiante en riesgo.'
                : 'No hay estudiantes.'
            }
            filas={visibles.map((e) => (
              <tr key={e.userId} className="border-t border-[var(--ac-borde)]">
                <td className={td}>
                  <div className="font-medium">{e.nombre}</div>
                  <div className="text-xs text-white/50">
                    {e.email}
                    {!e.activo && ' · desactivado'}
                  </div>
                </td>
                <td className={`${td} text-white/70`}>{e.acudiente || '—'}</td>
                <td className={`${td} text-center`}>{e.cursos}</td>
                <td
                  className={`${td} text-center ${e.motivos.includes('asistencia') ? 'font-semibold text-orange-400' : ''}`}
                >
                  {pct(e.asistencia)}
                  {e.ausencias > 0 && (
                    <span className="block text-xs text-white/50">
                      {e.ausencias} ausencia{e.ausencias === 1 ? '' : 's'}
                    </span>
                  )}
                </td>
                <td className={`${td} text-center`}>{nota(e.notaPromedio)}</td>
                <td className={`${td} text-amber-300`}>
                  {e.bajoNota.length
                    ? e.bajoNota.map((b) => (
                        <div key={b.curso}>
                          {b.curso}: {nota(b.nota)}
                        </div>
                      ))
                    : '—'}
                </td>
                <td className={td}>
                  {e.motivos.length ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-red-500/15 px-2 py-0.5 text-xs font-semibold text-red-400">
                      <AlertTriangle className="size-3" />
                      {e.motivos
                        .map((m) =>
                          m === 'asistencia' ? 'Asistencia' : 'Notas'
                        )
                        .join(' y ')}
                    </span>
                  ) : (
                    <span className="text-xs text-white/40">Sin riesgo</span>
                  )}
                </td>
              </tr>
            ))}
          />
        </>
      )}

      {pestana === 'cursos' && (
        <Tabla
          cabeza={[
            'Curso',
            'Educador',
            'Inscritos',
            'Completados',
            'Nota promedio',
            'Aprobados',
            'Reprobados',
            'Asistencia',
          ]}
          vacio="No hay cursos."
          filas={data.cursos.map((c) => (
            <tr key={c.id} className="border-t border-[var(--ac-borde)]">
              <td className={`${td} font-medium`}>{c.titulo}</td>
              <td className={`${td} text-white/70`}>{c.educador}</td>
              <td className={`${td} text-center`}>{c.inscritos}</td>
              <td className={`${td} text-center`}>{c.completados}</td>
              <td className={`${td} text-center`}>{nota(c.notaPromedio)}</td>
              <td className={`${td} text-center text-emerald-400`}>
                {c.aprobados}
              </td>
              <td className={`${td} text-center text-red-400`}>
                {c.reprobados}
              </td>
              <td className={`${td} text-center`}>{pct(c.asistencia)}</td>
            </tr>
          ))}
        />
      )}

      {pestana === 'educadores' && (
        <Tabla
          cabeza={[
            'Educador',
            'Cursos',
            'Estudiantes',
            'Nota promedio',
            'Asistencia',
          ]}
          vacio="No hay cursos con educador."
          filas={data.educadores.map((e) => (
            <tr key={e.educador} className="border-t border-[var(--ac-borde)]">
              <td className={`${td} font-medium`}>{e.educador}</td>
              <td className={`${td} text-center`}>{e.cursos}</td>
              <td className={`${td} text-center`}>{e.estudiantes}</td>
              <td className={`${td} text-center`}>{nota(e.notaPromedio)}</td>
              <td className={`${td} text-center`}>{pct(e.asistencia)}</td>
            </tr>
          ))}
        />
      )}

      {pestana === 'desercion' && (
        <>
          <p className="text-xs text-white/50">
            Estudiantes matriculados en cursos durante cada periodo y cuántos de
            ellos están hoy desactivados. Sin periodos configurados se agrupa
            por semestre.
          </p>
          <Tabla
            cabeza={['Periodo', 'Matriculados', 'Retirados', 'Deserción']}
            vacio="No hay matrículas registradas."
            filas={data.desercion.map((d) => (
              <tr key={d.periodo} className="border-t border-[var(--ac-borde)]">
                <td className={`${td} font-medium`}>{d.periodo}</td>
                <td className={`${td} text-center`}>{d.matriculados}</td>
                <td className={`${td} text-center`}>{d.retirados}</td>
                <td
                  className={`${td} text-center ${d.porcentaje > 0 ? 'text-red-400' : ''}`}
                >
                  {d.porcentaje} %
                </td>
              </tr>
            ))}
          />
        </>
      )}
    </div>
  );
}

function Tabla({
  cabeza,
  filas,
  vacio,
}: {
  cabeza: string[];
  filas: React.ReactNode[];
  vacio: string;
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
      <table className="w-full min-w-[760px] text-sm">
        <thead className="bg-[var(--ac-superficie)] text-left text-xs text-white/60 uppercase">
          <tr>
            {cabeza.map((c) => (
              <th key={c} className={th}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.length ? (
            filas
          ) : (
            <tr>
              <td
                colSpan={cabeza.length}
                className="p-6 text-center text-white/50"
              >
                {vacio}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
