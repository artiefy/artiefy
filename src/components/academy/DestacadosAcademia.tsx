'use client';

import { useState } from 'react';

import { Loader2, Search, Star, Trophy } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import { normalizeSearch } from '~/lib/utils';

import { EncabezadoArtiefy } from './seccion/comun';

// "Top / Destacados" de una academia (como el de Artiefy): buscador, lista de
// cursos con casillas Top y Destacado (los marcados primero) y paginación.
// Los Top salen en el carrusel "Top Cursos" del inicio del estudiante.

interface Curso {
  id: number;
  title: string;
  coverImageKey: string | null;
  isActive: boolean;
  top: boolean;
  destacado: boolean;
}

const POR_PAGINA = 10;
const puntaje = (c: Curso) => (c.top ? 1 : 0) + (c.destacado ? 1 : 0);

export function DestacadosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/cursos/destacados`;
  const { data, error, mutate } = useSWR(api, async (url: string) => {
    const res = await fetch(url);
    const j = (await res.json().catch(() => ({}))) as {
      cursos?: Curso[];
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudieron cargar los cursos');
    return j.cursos ?? [];
  });
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  const marcar = async (c: Curso, tipo: 'top' | 'destacado') => {
    const valor = !c[tipo];
    const previos = data;
    void mutate(
      (data ?? []).map((x) => (x.id === c.id ? { ...x, [tipo]: valor } : x)),
      { revalidate: false }
    );
    try {
      const res = await fetch(api, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ courseId: c.id, tipo, valor }),
      });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? 'Error al actualizar');
      toast.success('Curso actualizado');
    } catch (e) {
      void mutate(previos, { revalidate: false });
      toast.error((e as Error).message);
    }
  };

  const q = normalizeSearch(busqueda.trim());
  const filtrados = [...(data ?? [])]
    .filter((c) => !q || normalizeSearch(c.title).includes(q))
    .sort((a, b) => puntaje(b) - puntaje(a));
  const paginas = Math.max(1, Math.ceil(filtrados.length / POR_PAGINA));
  const actual = Math.min(pagina, paginas);
  const visibles = filtrados.slice(
    (actual - 1) * POR_PAGINA,
    actual * POR_PAGINA
  );
  const tops = (data ?? []).filter((c) => c.top).length;
  const destacados = (data ?? []).filter((c) => c.destacado).length;

  return (
    <div className="space-y-6">
      <EncabezadoArtiefy titulo="Top / Destacados">
        <div className="flex gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/15 px-3 py-1 font-semibold text-amber-300">
            <Trophy className="size-3.5" /> {tops} Top
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-[var(--ac-primario)]/15 px-3 py-1 font-semibold text-[var(--ac-primario)]">
            <Star className="size-3.5" /> {destacados} Destacados
          </span>
        </div>
      </EncabezadoArtiefy>

      <p className="text-sm text-white/60">
        Los cursos <strong className="text-white">Top</strong> aparecen en el
        carrusel “Top Cursos” del inicio de los estudiantes.
      </p>

      <label className="relative block max-w-md">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
        <input
          value={busqueda}
          onChange={(e) => {
            setBusqueda(e.target.value);
            setPagina(1);
          }}
          placeholder="Buscar curso…"
          className="h-10 w-full rounded-full border border-[var(--ac-borde)] bg-[var(--ac-superficie)] pr-4 pl-9 text-sm text-white placeholder:text-white/40"
        />
      </label>

      {error ? (
        <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-300">
          {(error as Error).message}
        </p>
      ) : !data ? (
        <Loader2 className="size-6 animate-spin text-white/50" />
      ) : visibles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/50">
          No hay cursos.
        </p>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[var(--ac-borde)]">
          <table className="w-full text-sm">
            <thead className="bg-[var(--ac-superficie)] text-left text-xs text-white/50 uppercase">
              <tr>
                <th className="px-4 py-3">Curso</th>
                <th className="px-4 py-3 text-center">Top</th>
                <th className="px-4 py-3 text-center">Destacado</th>
              </tr>
            </thead>
            <tbody>
              {visibles.map((c) => (
                <tr key={c.id} className="border-t border-white/5">
                  <td className="px-4 py-2.5">
                    <div className="flex items-center gap-3">
                      <div className="h-10 w-16 shrink-0 overflow-hidden rounded-md bg-[var(--ac-fondo)]">
                        {c.coverImageKey && (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={`${process.env.NEXT_PUBLIC_AWS_S3_URL}/${c.coverImageKey}`}
                            alt=""
                            className="size-full object-cover"
                          />
                        )}
                      </div>
                      <span
                        className={`font-medium ${c.isActive ? 'text-white' : 'text-white/50'}`}
                      >
                        {c.title}
                        {!c.isActive && (
                          <span className="ml-2 text-xs">(inactivo)</span>
                        )}
                      </span>
                    </div>
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={c.top}
                      onChange={() => void marcar(c, 'top')}
                      aria-label={`Top: ${c.title}`}
                      className="size-4 cursor-pointer accent-[var(--ac-primario)]"
                    />
                  </td>
                  <td className="px-4 py-2.5 text-center">
                    <input
                      type="checkbox"
                      checked={c.destacado}
                      onChange={() => void marcar(c, 'destacado')}
                      aria-label={`Destacado: ${c.title}`}
                      className="size-4 cursor-pointer accent-[var(--ac-primario)]"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {paginas > 1 && (
        <div className="flex items-center justify-center gap-2">
          {Array.from({ length: paginas }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => setPagina(n)}
              className={`size-8 rounded-full text-sm ${
                n === actual
                  ? 'bg-[var(--ac-primario)] font-bold text-[var(--ac-primario-texto)]'
                  : 'border border-[var(--ac-borde)] text-white hover:bg-white/5'
              }`}
            >
              {n}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
