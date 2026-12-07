'use client';

import {
  Loader2,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import useSWR from 'swr';
import { normalizeSearch } from '~/lib/utils';
import {
  EncabezadoArtiefy,
  enviar,
  Modal,
  useCursosAcademia,
} from './seccion/comun';

// "Parámetros" de evaluación de los cursos de una academia (como Parámetros
// de Artiefy): cada curso con sus parámetros (nombre, descripción, % y N° de
// actividades), el total que debe sumar 100% y un editor por curso.

interface Parametro {
  id: number;
  courseId: number;
  name: string;
  description: string;
  porcentaje: number;
  numberOfActivities: number;
}

interface Fila {
  name: string;
  description: string;
  porcentaje: string;
  numberOfActivities: string;
}

const vacia = (): Fila => ({
  name: '',
  description: '',
  porcentaje: '',
  numberOfActivities: '1',
});

export function ParametrosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/parametros`;
  const { data, error, mutate } = useSWR(api, async (url: string) => {
    const res = await fetch(url);
    const j = (await res.json().catch(() => ({}))) as
      | Parametro[]
      | { error?: string };
    if (!res.ok || !Array.isArray(j)) {
      throw new Error(
        (!Array.isArray(j) && j.error) || 'No se pudieron cargar los parámetros'
      );
    }
    return j;
  });
  const cursos = useCursosAcademia(slug);
  const [busqueda, setBusqueda] = useState('');
  const [editando, setEditando] = useState<{
    id: number;
    title: string;
  } | null>(null);

  const q = normalizeSearch(busqueda.trim());
  const visibles = cursos.filter(
    (c) =>
      !q ||
      normalizeSearch(c.title).includes(q) ||
      (data ?? []).some(
        (p) => p.courseId === c.id && normalizeSearch(p.name).includes(q)
      )
  );
  const conParametros = new Set((data ?? []).map((p) => p.courseId)).size;

  return (
    <div className="space-y-6">
      <EncabezadoArtiefy titulo="Parámetros de evaluación">
        <span className="rounded-full bg-[var(--ac-primario)]/15 px-3 py-1 text-xs font-semibold text-[var(--ac-primario)]">
          {conParametros} de {cursos.length} cursos calificables
        </span>
      </EncabezadoArtiefy>

      <label className="relative block max-w-md">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
        <input
          value={busqueda}
          onChange={(e) => setBusqueda(e.target.value)}
          placeholder="Buscar curso o parámetro…"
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {visibles.map((c) => {
            const lista = data.filter((p) => p.courseId === c.id);
            const total = lista.reduce((t, p) => t + p.porcentaje, 0);
            return (
              <section
                key={c.id}
                className="rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-4"
              >
                <div className="mb-3 flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="truncate font-semibold text-white">
                      {c.title}
                    </h2>
                    <p
                      className={`text-xs ${
                        lista.length === 0
                          ? 'text-white/40'
                          : total === 100
                            ? 'text-emerald-400'
                            : 'text-red-400'
                      }`}
                    >
                      {lista.length === 0
                        ? 'Sin parámetros (no calificable)'
                        : `Total: ${total}%`}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEditando({ id: c.id, title: c.title })}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--ac-borde)] px-3 py-1.5 text-xs text-white hover:bg-white/5"
                  >
                    {lista.length ? (
                      <Pencil className="size-3.5" />
                    ) : (
                      <Plus className="size-3.5" />
                    )}
                    {lista.length ? 'Editar' : 'Agregar'}
                  </button>
                </div>
                {lista.length > 0 && (
                  <ul className="space-y-1.5">
                    {lista.map((p) => (
                      <li
                        key={p.id}
                        className="flex items-center gap-3 rounded-lg bg-[var(--ac-fondo)]/50 px-3 py-2 text-sm"
                      >
                        <SlidersHorizontal className="size-4 shrink-0 text-[var(--ac-primario)]" />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-white">{p.name}</p>
                          {p.description && (
                            <p className="truncate text-xs text-white/50">
                              {p.description}
                            </p>
                          )}
                        </div>
                        <span className="text-xs text-white/60">
                          {p.numberOfActivities} act.
                        </span>
                        <span className="w-12 text-right font-semibold text-white">
                          {p.porcentaje}%
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      )}

      {editando && (
        <EditorParametros
          slug={slug}
          curso={editando}
          iniciales={(data ?? [])
            .filter((p) => p.courseId === editando.id)
            .map((p) => ({
              name: p.name,
              description: p.description,
              porcentaje: String(p.porcentaje),
              numberOfActivities: String(p.numberOfActivities),
            }))}
          onClose={() => setEditando(null)}
          onSaved={async () => {
            setEditando(null);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function EditorParametros({
  slug,
  curso,
  iniciales,
  onClose,
  onSaved,
}: {
  slug: string;
  curso: { id: number; title: string };
  iniciales: Fila[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [filas, setFilas] = useState<Fila[]>(
    iniciales.length ? iniciales : [vacia()]
  );
  const [guardando, setGuardando] = useState(false);
  const total = filas.reduce((t, f) => t + (Number(f.porcentaje) || 0), 0);
  const cambiar = (i: number, campo: keyof Fila, valor: string) =>
    setFilas(filas.map((f, j) => (j === i ? { ...f, [campo]: valor } : f)));

  const guardar = async () => {
    setGuardando(true);
    try {
      const lista = filas.filter((f) => f.name.trim() || f.porcentaje);
      await enviar(
        `/api/academia/${slug}/cursos/${curso.id}/parametros`,
        'PUT',
        lista.map((f) => ({
          name: f.name,
          description: f.description,
          porcentaje: Number(f.porcentaje),
          numberOfActivities: Number(f.numberOfActivities) || 1,
        }))
      );
      toast.success('Parámetros guardados');
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const input =
    'h-9 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-2 text-sm text-white placeholder:text-white/40';

  return (
    <Modal
      titulo={`Parámetros · ${curso.title}`}
      onClose={onClose}
      ancho="max-w-3xl"
    >
      <div className="space-y-3 p-5">
        {filas.map((f, i) => (
          <div
            key={i}
            className="grid grid-cols-[1fr_auto] gap-2 rounded-xl border border-white/10 p-3 sm:grid-cols-[2fr_3fr_90px_90px_auto]"
          >
            <input
              value={f.name}
              onChange={(e) => cambiar(i, 'name', e.target.value)}
              placeholder="Nombre"
              className={input}
            />
            <input
              value={f.description}
              onChange={(e) => cambiar(i, 'description', e.target.value)}
              placeholder="Descripción"
              className={`${input} col-span-2 sm:col-span-1`}
            />
            <input
              type="number"
              min={1}
              max={100}
              value={f.porcentaje}
              onChange={(e) => cambiar(i, 'porcentaje', e.target.value)}
              placeholder="%"
              className={input}
            />
            <input
              type="number"
              min={1}
              value={f.numberOfActivities}
              onChange={(e) => cambiar(i, 'numberOfActivities', e.target.value)}
              placeholder="N° act."
              title="Número de actividades"
              className={input}
            />
            <button
              type="button"
              onClick={() => setFilas(filas.filter((_, j) => j !== i))}
              aria-label="Quitar parámetro"
              className="flex size-9 items-center justify-center rounded-lg text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setFilas([...filas, vacia()])}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--ac-primario)]"
          >
            <Plus className="size-4" /> Agregar parámetro
          </button>
          <span
            className={`text-sm font-semibold ${
              total === 100 || filas.every((f) => !f.name && !f.porcentaje)
                ? 'text-emerald-400'
                : 'text-red-400'
            }`}
          >
            Total: {total}% {total !== 100 && '(debe sumar 100%)'}
          </span>
        </div>
        <p className="text-xs text-white/50">
          Sin parámetros el curso no es calificable.
        </p>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-full border border-[var(--ac-borde)] px-4 py-2 text-sm text-white"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={guardando}
            onClick={() => void guardar()}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 py-2 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
          >
            {guardando && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}
