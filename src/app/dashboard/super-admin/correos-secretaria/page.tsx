'use client';

import React, { useEffect, useState } from 'react';

import { useUser } from '@clerk/nextjs';
import { FiEye, FiRefreshCw, FiSearch, FiSend, FiX } from 'react-icons/fi';

interface Notificacion {
  id: number;
  createdAt: string;
  estudiante: string;
  correoEstudiante: string;
  programa: string;
  estado: 'success' | 'failed';
  vacio: boolean;
  reenviadoEn: string | null;
}

interface Filtros {
  q: string;
  desde: string;
  hasta: string;
  soloVacios: boolean;
}

const LOTE = 10;

const fechaHora = (iso: string) =>
  new Date(iso).toLocaleString('es-CO', {
    timeZone: 'America/Bogota',
    dateStyle: 'medium',
    timeStyle: 'short',
  });

export default function CorreosSecretariaPage() {
  const { user, isLoaded } = useUser();
  const esSuperAdmin = user?.publicMetadata?.role === 'super-admin';

  const [items, setItems] = useState<Notificacion[]>([]);
  const [cargando, setCargando] = useState(false);
  const [filtros, setFiltros] = useState<Filtros>({
    q: '',
    desde: '',
    hasta: '',
    soloVacios: true,
  });
  const [seleccion, setSeleccion] = useState<Set<number>>(new Set());
  const [enviando, setEnviando] = useState<{
    hechos: number;
    total: number;
  } | null>(null);
  const [resumen, setResumen] = useState<string | null>(null);
  const [vista, setVista] = useState<{
    titulo: string;
    html: string | null;
    error?: string;
  } | null>(null);

  async function cargar(f: Filtros = filtros) {
    setCargando(true);
    try {
      const params = new URLSearchParams();
      if (f.q.trim()) params.set('q', f.q.trim());
      if (f.desde) params.set('desde', f.desde);
      if (f.hasta) params.set('hasta', f.hasta);
      if (f.soloVacios) params.set('soloVacios', '1');
      const res = await fetch(
        `/api/super-admin/form-inscription/notificaciones?${params.toString()}`
      );
      const data = (await res.json()) as {
        items?: Notificacion[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'Error');
      setItems(data.items ?? []);
      setSeleccion(new Set());
    } catch (e) {
      console.error(e);
      alert('No se pudo cargar el historial de correos');
    } finally {
      setCargando(false);
    }
  }

  // Recarga al cambiar filtros (la búsqueda con una pausa corta).
  useEffect(() => {
    if (!esSuperAdmin) return;
    const t = setTimeout(() => void cargar(filtros), 400);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, esSuperAdmin]);

  function alternar(id: number) {
    setSeleccion((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const todosMarcados =
    items.length > 0 && items.every((it) => seleccion.has(it.id));

  function alternarTodos() {
    setSeleccion(todosMarcados ? new Set() : new Set(items.map((it) => it.id)));
  }

  function marcarVaciosSinReenviar() {
    setSeleccion(
      new Set(
        items.filter((it) => it.vacio && !it.reenviadoEn).map((it) => it.id)
      )
    );
  }

  async function verCorreo(it: Notificacion) {
    setVista({ titulo: it.estudiante || it.correoEstudiante, html: null });
    try {
      const res = await fetch(
        `/api/super-admin/form-inscription/notificaciones?vista=${it.id}`
      );
      const data = (await res.json()) as {
        subject?: string;
        html?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'No se pudo armar el correo');
      setVista({ titulo: data.subject ?? '', html: data.html ?? '' });
    } catch (e) {
      setVista({
        titulo: it.estudiante,
        html: null,
        error: e instanceof Error ? e.message : 'Error',
      });
    }
  }

  async function reenviar() {
    const ids = items.filter((it) => seleccion.has(it.id)).map((it) => it.id);
    if (ids.length === 0) return;
    const yaReenviados = items.filter(
      (it) => seleccion.has(it.id) && it.reenviadoEn
    ).length;
    const confirmacion =
      `¿Reenviar ${ids.length} correo(s) a Secretaría Académica ` +
      `(secretariaacademica@ciadet.co)?` +
      (yaReenviados
        ? `\n\n${yaReenviados} de ellos ya se habían reenviado antes.`
        : '');
    if (!confirm(confirmacion)) return;

    setResumen(null);
    setEnviando({ hechos: 0, total: ids.length });
    let ok = 0;
    const fallidos: string[] = [];
    for (let i = 0; i < ids.length; i += LOTE) {
      const lote = ids.slice(i, i + LOTE);
      try {
        const res = await fetch(
          '/api/super-admin/form-inscription/notificaciones',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ ids: lote }),
          }
        );
        const data = (await res.json()) as {
          resultados?: { id: number; ok: boolean; error?: string }[];
          error?: string;
        };
        if (!res.ok) throw new Error(data.error ?? 'Error');
        for (const r of data.resultados ?? []) {
          if (r.ok) ok++;
          else {
            const it = items.find((x) => x.id === r.id);
            fallidos.push(`${it?.estudiante ?? r.id}: ${r.error ?? 'error'}`);
          }
        }
      } catch (e) {
        for (const id of lote) {
          const it = items.find((x) => x.id === id);
          fallidos.push(
            `${it?.estudiante ?? id}: ${e instanceof Error ? e.message : 'error'}`
          );
        }
      }
      setEnviando({
        hechos: Math.min(i + LOTE, ids.length),
        total: ids.length,
      });
    }
    setEnviando(null);
    setResumen(
      `✅ Reenviados: ${ok}` +
        (fallidos.length
          ? ` · ❌ Fallidos: ${fallidos.length}\n${fallidos.join('\n')}`
          : '')
    );
    await cargar();
  }

  if (!isLoaded) return null;
  if (!esSuperAdmin) {
    return (
      <div className="p-6">
        <h1 className="text-lg font-semibold">No autorizado</h1>
      </div>
    );
  }

  const inputClase = `
    rounded-lg border border-gray-700 bg-gray-900 px-3 py-2.5 text-sm
    text-white outline-none
    focus:border-primary focus:ring-1 focus:ring-primary
  `;

  return (
    <div
      className="
        p-4
        md:p-6
      "
    >
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight text-white">
          Correos a Secretaría Académica
        </h1>
        <p className="mt-1 text-sm text-gray-400">
          Avisos de &quot;Nueva matrícula/compra&quot; enviados al inscribir a
          un estudiante. Los marcados como{' '}
          <span className="font-semibold text-amber-300">vacío</span> salieron
          sin contenido entre el 20 nov 2025 y el 6 dic 2026: selecciónalos y
          reenvíalos.
        </p>
      </div>

      {/* filtros */}
      <div
        className="
          mb-4 flex flex-col gap-3
          lg:flex-row lg:flex-wrap lg:items-end
        "
      >
        <div className="relative">
          <FiSearch className="absolute top-3 left-2.5 text-gray-400" />
          <input
            className={`w-full pl-8 lg:w-72 ${inputClase}`}
            placeholder="Buscar estudiante, correo o programa..."
            value={filtros.q}
            onChange={(e) => setFiltros({ ...filtros, q: e.target.value })}
          />
        </div>
        <label className="flex flex-col gap-1 text-xs text-gray-400">
          Desde
          <input
            type="date"
            className={inputClase}
            value={filtros.desde}
            onChange={(e) => setFiltros({ ...filtros, desde: e.target.value })}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-gray-400">
          Hasta
          <input
            type="date"
            className={inputClase}
            value={filtros.hasta}
            onChange={(e) => setFiltros({ ...filtros, hasta: e.target.value })}
          />
        </label>
        <label
          className="
            flex items-center gap-2 py-2.5 text-sm text-gray-200 select-none
          "
        >
          <input
            type="checkbox"
            className="size-4 accent-cyan-500"
            checked={filtros.soloVacios}
            onChange={(e) =>
              setFiltros({ ...filtros, soloVacios: e.target.checked })
            }
          />
          Solo los que salieron vacíos
        </label>
        <button
          onClick={() => void cargar()}
          className="
            flex items-center justify-center gap-2 rounded-lg bg-gray-800 px-4
            py-2.5 text-sm font-medium text-white
            hover:bg-gray-700
          "
        >
          <FiRefreshCw className="size-4" /> Recargar
        </button>
      </div>

      {/* acciones */}
      <div
        className="
          mb-3 flex flex-col gap-2 rounded-xl border border-gray-800
          bg-gray-900/60 p-3
          sm:flex-row sm:items-center sm:justify-between
        "
      >
        <div className="flex flex-wrap items-center gap-2 text-sm text-gray-300">
          <span>
            {seleccion.size} seleccionado(s) de {items.length}
          </span>
          <button
            onClick={marcarVaciosSinReenviar}
            className="
              rounded-md bg-gray-800 px-3 py-1.5 text-xs
              hover:bg-gray-700
            "
          >
            Marcar vacíos sin reenviar
          </button>
          {seleccion.size > 0 && (
            <button
              onClick={() => setSeleccion(new Set())}
              className="
                rounded-md bg-gray-800 px-3 py-1.5 text-xs
                hover:bg-gray-700
              "
            >
              Quitar selección
            </button>
          )}
        </div>
        <button
          disabled={seleccion.size === 0 || enviando !== null}
          onClick={() => void reenviar()}
          className="
            flex items-center justify-center gap-2 rounded-lg bg-cyan-600 px-5
            py-2.5 text-sm font-semibold text-white
            hover:bg-cyan-500
            disabled:cursor-not-allowed disabled:opacity-50
          "
        >
          <FiSend className="size-4" />
          {enviando
            ? `Enviando ${enviando.hechos}/${enviando.total}…`
            : `Reenviar a Secretaría (${seleccion.size})`}
        </button>
      </div>

      {resumen && (
        <pre
          className="
            mb-3 rounded-lg border border-gray-700 bg-gray-900 p-3 text-sm
            whitespace-pre-wrap text-gray-200
          "
        >
          {resumen}
        </pre>
      )}

      <div
        className="
          overflow-x-auto rounded-xl border border-gray-800 bg-gray-900
        "
      >
        <table className="w-full min-w-[760px] text-left text-sm text-gray-200">
          <thead
            className="
              bg-gray-800 text-xs font-semibold tracking-wider text-gray-300
              uppercase
            "
          >
            <tr>
              <th className="w-10 px-4 py-3">
                <input
                  type="checkbox"
                  className="size-4 accent-cyan-500"
                  checked={todosMarcados}
                  onChange={alternarTodos}
                  aria-label="Seleccionar todos"
                />
              </th>
              <th className="px-4 py-3">Fecha</th>
              <th className="px-4 py-3">Estudiante</th>
              <th className="px-4 py-3">Programa</th>
              <th className="px-4 py-3">Estado</th>
              <th className="px-4 py-3 text-right">Ver</th>
            </tr>
          </thead>
          <tbody>
            {cargando && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-400">
                  Cargando...
                </td>
              </tr>
            )}
            {!cargando && items.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-6 text-center text-gray-400">
                  No hay correos con estos filtros
                </td>
              </tr>
            )}
            {!cargando &&
              items.map((it) => (
                <tr
                  key={it.id}
                  onClick={() => alternar(it.id)}
                  className={`
                    cursor-pointer border-t border-gray-800 transition-colors
                    hover:bg-gray-800/60
                    ${seleccion.has(it.id) ? 'bg-cyan-950/40' : ''}
                  `}
                >
                  <td className="px-4 py-3">
                    <input
                      type="checkbox"
                      className="size-4 accent-cyan-500"
                      checked={seleccion.has(it.id)}
                      onChange={() => alternar(it.id)}
                      onClick={(e) => e.stopPropagation()}
                      aria-label={`Seleccionar ${it.estudiante}`}
                    />
                  </td>
                  <td className="px-4 py-3 text-xs whitespace-nowrap text-gray-400">
                    {fechaHora(it.createdAt)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-white">
                      {it.estudiante || '—'}
                    </div>
                    <div className="text-xs text-gray-400">
                      {it.correoEstudiante}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-gray-300">{it.programa}</td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1">
                      {it.estado === 'failed' ? (
                        <span className="rounded-full bg-red-900/60 px-2 py-0.5 text-xs text-red-200">
                          No se envió
                        </span>
                      ) : it.vacio ? (
                        <span className="rounded-full bg-amber-900/60 px-2 py-0.5 text-xs text-amber-200">
                          Vacío
                        </span>
                      ) : (
                        <span className="rounded-full bg-emerald-900/60 px-2 py-0.5 text-xs text-emerald-200">
                          Enviado
                        </span>
                      )}
                      {it.reenviadoEn && (
                        <span
                          className="rounded-full bg-cyan-900/60 px-2 py-0.5 text-xs text-cyan-200"
                          title={fechaHora(it.reenviadoEn)}
                        >
                          Reenviado
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        void verCorreo(it);
                      }}
                      title="Ver cómo queda el correo"
                      className="
                        rounded-md bg-gray-800 p-2
                        hover:bg-gray-700
                      "
                    >
                      <FiEye />
                    </button>
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>

      {vista && (
        <div
          className="fixed inset-0 z-[9999] grid place-items-center bg-black/70 p-3"
          onClick={() => setVista(null)}
        >
          <div
            className="
              flex h-[min(85dvh,820px)] w-full max-w-3xl flex-col overflow-hidden
              rounded-2xl border border-gray-700 bg-gray-900
            "
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3 border-b border-gray-800 px-4 py-3">
              <h2 className="truncate text-sm font-semibold text-white">
                {vista.titulo}
              </h2>
              <button
                onClick={() => setVista(null)}
                className="
                  rounded-md p-1 text-gray-300
                  hover:bg-gray-800
                "
                aria-label="Cerrar"
              >
                <FiX />
              </button>
            </div>
            <div className="flex-1 bg-white">
              {vista.error ? (
                <p className="p-6 text-sm text-red-600">{vista.error}</p>
              ) : vista.html === null ? (
                <p className="p-6 text-sm text-gray-500">Cargando...</p>
              ) : (
                <iframe
                  title="Vista previa del correo"
                  sandbox=""
                  srcDoc={vista.html}
                  className="size-full"
                />
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
