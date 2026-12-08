'use client';

import { useState } from 'react';

import { Download, Loader2, Search } from 'lucide-react';
import useSWR from 'swr';
import * as XLSX from 'xlsx';

import { type EstadoMora } from '~/lib/academy/cartera-calculo';
import { type FilaReporteCartera } from '~/server/academy/reporte-cartera';

import { CarteraEstudianteAcademia } from './CarteraEstudianteAcademia';

// Finanzas › Reporte de cartera de una academia (requisitos 8.1 y 8.2):
// cartera vencida por edades, filtros por estado, días de mora, programa y
// búsqueda, exportación a Excel y la cartera de cada estudiante al hacer
// clic en su fila.

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const fecha = (f: string | null) =>
  f ? new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO') : '—';

const ESTADOS: Record<EstadoMora, { texto: string; clase: string }> = {
  al_dia: { texto: 'Al día', clase: 'bg-emerald-500/15 text-emerald-500' },
  gracia: { texto: 'En gracia', clase: 'bg-amber-500/15 text-amber-500' },
  restringido: {
    texto: 'Restringido',
    clase: 'bg-orange-500/15 text-orange-500',
  },
  suspendido: { texto: 'Suspendido', clase: 'bg-red-500/15 text-red-500' },
};

const RANGOS: { id: string; texto: string; desde: number; hasta: number }[] = [
  { id: '0-30', texto: '1 a 30 días', desde: 1, hasta: 30 },
  { id: '31-60', texto: '31 a 60 días', desde: 31, hasta: 60 },
  { id: '61-90', texto: '61 a 90 días', desde: 61, hasta: 90 },
  { id: '90+', texto: 'Más de 90 días', desde: 91, hasta: Infinity },
];

// Registro del recálculo diario de la mora (5.2).
interface Corrida {
  fecha: string;
  revisados: number;
  cambios: number;
  detalle: { userId: string; nombre: string; de: string; a: string }[];
  createdAt: string;
}

const textoEstado = (e: string) =>
  ESTADOS[e as EstadoMora]?.texto ?? e.replace('_', ' ');

export function ReporteCarteraAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/cartera`;
  const { data, error, isLoading, mutate } = useSWR(api, async (u: string) => {
    const res = await fetch(u);
    const j = (await res.json().catch(() => ({}))) as {
      filas?: FilaReporteCartera[];
      corridas?: Corrida[];
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar la cartera');
    return { filas: j.filas ?? [], corridas: j.corridas ?? [] };
  });
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState<EstadoMora | ''>('');
  const [mora, setMora] = useState('');
  const [programa, setPrograma] = useState('');
  const [abierto, setAbierto] = useState<string | null>(null);

  const filas = data?.filas ?? [];
  const corridas = data?.corridas ?? [];
  const programas = [...new Set(filas.map((f) => f.programa).filter(Boolean))];
  const rango = RANGOS.find((r) => r.id === mora);
  const t = q.trim().toLowerCase();
  const visibles = filas.filter(
    (f) =>
      (!estado || f.estado === estado) &&
      (!programa || f.programa === programa) &&
      (mora === ''
        ? true
        : mora === 'mora'
          ? f.diasMora > 0
          : mora === '30+'
            ? f.diasMora > 30
            : !!rango &&
              f.diasMora >= rango.desde &&
              f.diasMora <= rango.hasta) &&
      (!t ||
        f.nombre.toLowerCase().includes(t) ||
        f.email.toLowerCase().includes(t) ||
        f.documento.includes(t))
  );

  const totalVencido = filas.reduce((s, f) => s + f.vencido, 0);
  const porRango = RANGOS.map((r) => ({
    ...r,
    total: filas
      .filter((f) => f.diasMora >= r.desde && f.diasMora <= r.hasta)
      .reduce((s, f) => s + f.vencido, 0),
    n: filas.filter((f) => f.diasMora >= r.desde && f.diasMora <= r.hasta)
      .length,
  }));

  const exportar = () => {
    const hoja = XLSX.utils.json_to_sheet(
      visibles.map((f) => ({
        Estudiante: f.nombre,
        Documento: f.documento,
        Correo: f.email,
        Teléfono: f.telefono,
        Programa: f.programa,
        'Responsable de pago': f.responsable,
        'Contacto responsable': f.contactoResponsable,
        'Valor programa': f.valorPrograma,
        Pagado: f.pagado,
        Saldo: f.saldo,
        Vencido: f.vencido,
        'Días de mora': f.diasMora,
        Estado: ESTADOS[f.estado].texto,
        'Próximo vencimiento': f.proximoVencimiento ?? '',
        'Prórroga hasta': f.prorrogaHasta ?? '',
      }))
    );
    const libro = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(libro, hoja, 'Cartera');
    XLSX.writeFile(
      libro,
      `cartera-${slug}-${new Date().toISOString().slice(0, 10)}.xlsx`
    );
  };

  const campo =
    'h-9 rounded-lg border border-[var(--ac-borde)] bg-[var(--ac-superficie)] px-2.5 text-sm text-white focus:border-[var(--ac-primario)] focus:outline-none';

  return (
    <div className="space-y-4 text-white">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ac-primario)]">
            Reporte de cartera
          </h1>
          <p className="text-sm text-white/60">
            Estudiantes con plan de pagos: saldo, cuotas vencidas y días de
            mora.
          </p>
        </div>
        {/* 7.7: todos los datos de la academia en un ZIP de CSV. */}
        <a
          href={`/api/academia/${slug}/exportar`}
          className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--ac-borde)] px-4 text-sm font-medium text-white hover:bg-white/10"
        >
          <Download className="size-4" /> Exportar todos los datos (ZIP)
        </a>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
        <div className="rounded-xl border border-red-500/30 bg-red-500/10 p-3">
          <p className="text-xs text-white/60 uppercase">Cartera vencida</p>
          <p className="text-lg font-bold text-red-400">{cop(totalVencido)}</p>
          <p className="text-xs text-white/50">
            {filas.filter((f) => f.diasMora > 0).length} de {filas.length}{' '}
            estudiantes
          </p>
        </div>
        {porRango.map((r) => (
          <button
            key={r.id}
            type="button"
            onClick={() => setMora(mora === r.id ? '' : r.id)}
            className={`rounded-xl border p-3 text-left transition-colors ${
              mora === r.id
                ? 'border-[var(--ac-primario)] bg-[var(--ac-primario)]/10'
                : 'border-[var(--ac-borde)] bg-[var(--ac-superficie)] hover:border-[var(--ac-primario)]/50'
            }`}
          >
            <p className="text-xs text-white/60 uppercase">{r.texto}</p>
            <p className="text-lg font-bold text-white">{cop(r.total)}</p>
            <p className="text-xs text-white/50">{r.n} estudiantes</p>
          </button>
        ))}
      </div>

      {/* Recálculo diario de la mora (5.2) */}
      <details className="rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] px-4 py-2.5 text-sm">
        <summary className="cursor-pointer text-white/70">
          Recálculo diario de la mora (00:05):{' '}
          {corridas[0]
            ? `último el ${fecha(corridas[0].fecha)} · ${corridas[0].revisados} revisados · ${corridas[0].cambios} cambiaron de estado`
            : 'todavía no ha corrido'}
        </summary>
        {corridas.length > 0 && (
          <ul className="mt-2 space-y-1 text-xs text-white/60">
            {corridas.map((c) => (
              <li key={c.fecha}>
                <strong className="text-white/80">{fecha(c.fecha)}</strong>:{' '}
                {c.revisados} revisados, {c.cambios} cambios
                {c.detalle.length > 0 &&
                  ` — ${c.detalle
                    .slice(0, 6)
                    .map(
                      (d) =>
                        `${d.nombre}: ${textoEstado(d.de)} → ${textoEstado(d.a)}`
                    )
                    .join('; ')}${c.detalle.length > 6 ? '…' : ''}`}
              </li>
            ))}
          </ul>
        )}
      </details>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-white/40" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por nombre, correo o documento…"
            className={`${campo} w-full pl-8`}
          />
        </div>
        <select
          value={estado}
          onChange={(e) => setEstado(e.target.value as EstadoMora | '')}
          className={campo}
          aria-label="Estado"
        >
          <option value="">Todos los estados</option>
          {(Object.keys(ESTADOS) as EstadoMora[]).map((k) => (
            <option key={k} value={k}>
              {ESTADOS[k].texto}
            </option>
          ))}
        </select>
        <select
          value={mora}
          onChange={(e) => setMora(e.target.value)}
          className={campo}
          aria-label="Días de mora"
        >
          <option value="">Cualquier mora</option>
          <option value="mora">Con mora</option>
          <option value="30+">Más de 30 días</option>
          {RANGOS.map((r) => (
            <option key={r.id} value={r.id}>
              {r.texto}
            </option>
          ))}
        </select>
        {programas.length > 0 && (
          <select
            value={programa}
            onChange={(e) => setPrograma(e.target.value)}
            className={campo}
            aria-label="Programa"
          >
            <option value="">Todos los programas</option>
            {programas.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
        <button
          type="button"
          onClick={exportar}
          disabled={visibles.length === 0}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
        >
          <Download className="size-4" /> Exportar ({visibles.length})
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
        <table className="w-full min-w-[980px] text-sm">
          <thead className="bg-[var(--ac-superficie)] text-left text-xs text-white/60 uppercase">
            <tr>
              <th className="px-3 py-2.5">Estudiante</th>
              <th className="px-3 py-2.5">Programa</th>
              <th className="px-3 py-2.5">Responsable de pago</th>
              <th className="px-3 py-2.5 text-right">Saldo</th>
              <th className="px-3 py-2.5 text-right">Vencido</th>
              <th className="px-3 py-2.5 text-center">Días</th>
              <th className="px-3 py-2.5">Estado</th>
              <th className="px-3 py-2.5">Próximo vence</th>
            </tr>
          </thead>
          <tbody>
            {isLoading && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-white/50">
                  <Loader2 className="mx-auto size-5 animate-spin" />
                </td>
              </tr>
            )}
            {error && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-red-400">
                  {(error as Error).message}
                </td>
              </tr>
            )}
            {data && visibles.length === 0 && (
              <tr>
                <td colSpan={8} className="p-6 text-center text-white/50">
                  {filas.length === 0
                    ? 'Ningún estudiante tiene valor del programa registrado.'
                    : 'Nadie coincide con los filtros.'}
                </td>
              </tr>
            )}
            {visibles.map((f) => (
              <tr
                key={f.userId}
                onClick={() => setAbierto(f.userId)}
                className="cursor-pointer border-t border-[var(--ac-borde)] hover:bg-white/5"
              >
                <td className="px-3 py-2">
                  <div className="font-medium text-white">{f.nombre}</div>
                  <div className="text-xs text-white/50">
                    {[f.documento, f.email].filter(Boolean).join(' · ')}
                  </div>
                </td>
                <td className="px-3 py-2 text-white/70">{f.programa || '—'}</td>
                <td className="px-3 py-2">
                  <div className="text-white/80">{f.responsable}</div>
                  <div className="text-xs text-white/50">
                    {f.contactoResponsable || '—'}
                  </div>
                </td>
                <td className="px-3 py-2 text-right text-white">
                  {cop(f.saldo)}
                </td>
                <td
                  className={`px-3 py-2 text-right font-semibold ${f.vencido ? 'text-red-400' : 'text-white/40'}`}
                >
                  {cop(f.vencido)}
                </td>
                <td className="px-3 py-2 text-center text-white/80">
                  {f.diasMora || '—'}
                </td>
                <td className="px-3 py-2">
                  <span
                    className={`rounded-full px-2 py-0.5 text-xs font-semibold ${ESTADOS[f.estado].clase}`}
                    title={
                      f.prorrogaHasta
                        ? `Prórroga hasta ${fecha(f.prorrogaHasta)}`
                        : undefined
                    }
                  >
                    {ESTADOS[f.estado].texto}
                    {f.prorrogaHasta && ' · prórroga'}
                  </span>
                </td>
                <td className="px-3 py-2 text-white/70">
                  {fecha(f.proximoVencimiento)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {abierto && (
        <CarteraEstudianteAcademia
          slug={slug}
          userId={abierto}
          onClose={() => setAbierto(null)}
          onCambio={() => void mutate()}
        />
      )}
    </div>
  );
}
