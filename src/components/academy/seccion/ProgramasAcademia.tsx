'use client';

import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Layers,
  Loader2,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { Route } from 'next';
import Link from 'next/link';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  ConfirmarEliminar,
  enviar,
  EstadoCarga,
  estilos,
  Modal,
  useCursosAcademia,
  useDatosAcademia,
} from './comun';

// Programas de la academia (como "Todos los programas" de Artiefy): tarjetas
// con sus cursos, crear/editar en un modal y eliminar con confirmación.

export type TipoPrograma =
  | 'formacion_laboral'
  | 'formacion_academica'
  | 'curso_libre'
  | 'diplomado';
export type EstadoPrograma = 'borrador' | 'activo' | 'archivado';

export interface Programa {
  id: number;
  title: string;
  description: string | null;
  isActive: boolean;
  nombreCertificado?: string | null;
  tipo?: TipoPrograma;
  horas?: number | null;
  registroEtdh?: string | null;
  tipoCertificado?: string | null;
  estado?: EstadoPrograma;
  cursos: {
    id: number;
    title: string;
    horas?: number | null;
    requiereAnterior?: boolean;
  }[];
}

export const TIPOS_PROGRAMA: [TipoPrograma, string][] = [
  ['formacion_laboral', 'Formación laboral (ETDH)'],
  ['formacion_academica', 'Formación académica (ETDH)'],
  ['curso_libre', 'Curso libre'],
  ['diplomado', 'Diplomado'],
];
const ESTADOS: [EstadoPrograma, string][] = [
  ['borrador', 'Borrador'],
  ['activo', 'Activo (publicado)'],
  ['archivado', 'Archivado'],
];
const esEtdh = (t?: TipoPrograma) =>
  t === 'formacion_laboral' || t === 'formacion_academica';
// Oferta informal (curso libre, diplomado) de más de 160 horas: aviso 7.5.
const HORAS_MAX_INFORMAL = 160;
const avisoHoras = (p: Pick<Programa, 'tipo' | 'horas'>) =>
  !esEtdh(p.tipo) && (p.horas ?? 0) > HORAS_MAX_INFORMAL;
const estadoDe = (p: Programa): EstadoPrograma =>
  p.estado ?? (p.isActive ? 'activo' : 'archivado');

export function ProgramasAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/programas`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    programas: Programa[];
  }>(api);
  const cursos = useCursosAcademia(slug);
  // undefined: cerrado; null: nuevo.
  const [editando, setEditando] = useState<Programa | null>();
  const [borrando, setBorrando] = useState<Programa | null>(null);

  if (!data) {
    return (
      <EstadoCarga
        cargando={isLoading}
        error={error}
        sqlPendiente={sqlPendiente}
        script="academy_programas.sql"
      />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => setEditando(null)}
          className={estilos.boton}
        >
          <Plus className="size-4" /> Crear programa
        </button>
      </div>

      {data.programas.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--ac-borde)] p-10 text-center text-white/50">
          Todavía no hay programas. Crea uno y agrúpale cursos.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.programas.map((p) => (
            <article
              key={p.id}
              className={`${estilos.tarjeta} flex flex-col gap-3 ${estadoDe(p) === 'archivado' ? 'opacity-60' : ''}`}
            >
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ac-primario)]/15 text-[var(--ac-primario)]">
                  <Layers className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  {/* Como en Artiefy: el programa abre su detalle. */}
                  <Link
                    href={`/dashboard/super-admin/programas/${p.id}` as Route}
                    className="font-bold text-white hover:text-[var(--ac-primario)] hover:underline"
                  >
                    {p.title}
                  </Link>
                  <div className="mt-1 flex flex-wrap gap-1">
                    <span
                      className={`${estilos.chip} border-white/15 text-white/60`}
                    >
                      {TIPOS_PROGRAMA.find(([t]) => t === p.tipo)?.[1] ??
                        'Curso libre'}
                    </span>
                    {estadoDe(p) !== 'activo' && (
                      <span
                        className={`${estilos.chip} border-amber-500/40 text-amber-400`}
                      >
                        {estadoDe(p) === 'borrador' ? 'Borrador' : 'Archivado'}
                      </span>
                    )}
                    {p.horas != null && (
                      <span
                        className={`${estilos.chip} border-white/15 text-white/60`}
                      >
                        {p.horas} h
                      </span>
                    )}
                  </div>
                  {p.registroEtdh && (
                    <p className="mt-1 text-xs text-white/50">
                      Registro: {p.registroEtdh}
                    </p>
                  )}
                  {avisoHoras(p) && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-amber-400">
                      <AlertTriangle className="size-3.5" /> Más de{' '}
                      {HORAS_MAX_INFORMAL} h como oferta informal: revisa si
                      debe ser ETDH.
                    </p>
                  )}
                </div>
              </div>
              {p.description && (
                <p className="line-clamp-3 text-sm text-white/60">
                  {p.description}
                </p>
              )}
              <div className="flex flex-wrap gap-1">
                {p.cursos.length === 0 ? (
                  <span className="text-xs text-white/40">Sin cursos</span>
                ) : (
                  p.cursos.map((c) => (
                    <span
                      key={c.id}
                      className={`${estilos.chip} border-[var(--ac-primario)]/30 bg-[var(--ac-primario)]/10 text-[var(--ac-primario)]`}
                    >
                      {c.title}
                    </span>
                  ))
                )}
              </div>
              <div className="mt-auto flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditando(p)}
                  className={`${estilos.botonSec} h-9 flex-1`}
                >
                  <Pencil className="size-4" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => setBorrando(p)}
                  aria-label={`Eliminar ${p.title}`}
                  className="inline-flex h-9 items-center justify-center rounded-full px-3 text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="size-4" />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editando !== undefined && (
        <FormularioPrograma
          api={api}
          programa={editando}
          cursos={cursos}
          onClose={() => setEditando(undefined)}
          onSaved={async () => {
            setEditando(undefined);
            await mutate();
          }}
        />
      )}
      {borrando && (
        <ConfirmarEliminar
          titulo="Eliminar programa"
          texto={
            <>
              ¿Eliminar el programa{' '}
              <span className="font-semibold text-white">
                “{borrando.title}”
              </span>
              ? Sus cursos no se borran.
            </>
          }
          onClose={() => setBorrando(null)}
          onConfirmar={async () => {
            try {
              await enviar(`${api}/${borrando.id}`, 'DELETE');
              toast.success('Programa eliminado');
              setBorrando(null);
              await mutate();
            } catch (err) {
              toast.error((err as Error).message);
            }
          }}
        />
      )}
    </div>
  );
}

export function FormularioPrograma({
  api,
  programa,
  cursos,
  onClose,
  onSaved,
}: {
  api: string;
  programa: Programa | null;
  cursos: { id: number; title: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [title, setTitle] = useState(programa?.title ?? '');
  const [description, setDescription] = useState(programa?.description ?? '');
  const [nombreCertificado, setNombreCertificado] = useState(
    programa?.nombreCertificado ?? ''
  );
  const [tipo, setTipo] = useState<TipoPrograma>(
    programa?.tipo ?? 'curso_libre'
  );
  const [horas, setHoras] = useState(
    programa?.horas != null ? String(programa.horas) : ''
  );
  const [registroEtdh, setRegistroEtdh] = useState(
    programa?.registroEtdh ?? ''
  );
  const [tipoCertificado, setTipoCertificado] = useState(
    programa?.tipoCertificado ?? ''
  );
  const [estado, setEstado] = useState<EstadoPrograma>(
    programa ? estadoDe(programa) : 'borrador'
  );
  // Cursos elegidos, en orden, con sus horas.
  const [elegidos, setElegidos] = useState<
    { id: number; horas: string; requiereAnterior: boolean }[]
  >(
    programa?.cursos.map((c) => ({
      id: c.id,
      horas: c.horas != null ? String(c.horas) : '',
      requiereAnterior: !!c.requiereAnterior,
    })) ?? []
  );
  const [guardando, setGuardando] = useState(false);

  const etdh = esEtdh(tipo);
  const faltaRegistro = etdh && estado === 'activo' && !registroEtdh.trim();
  const tituloDe = (id: number) => cursos.find((c) => c.id === id)?.title ?? '';
  const mover = (i: number, d: -1 | 1) =>
    setElegidos((l) => {
      const j = i + d;
      if (j < 0 || j >= l.length) return l;
      const n = [...l];
      [n[i], n[j]] = [n[j]!, n[i]!];
      return n;
    });

  const guardar = async () => {
    setGuardando(true);
    try {
      await enviar(
        programa ? `${api}/${programa.id}` : api,
        programa ? 'PATCH' : 'POST',
        {
          title,
          description,
          nombreCertificado,
          tipo,
          horas: horas || null,
          registroEtdh,
          tipoCertificado,
          estado,
          isActive: estado === 'activo',
          courseIds: elegidos.map((c) => c.id),
          horasCursos: Object.fromEntries(
            elegidos.map((c) => [c.id, c.horas || null])
          ),
          // El primero no tiene anterior.
          requiereAnterior: elegidos
            .filter((c, i) => i > 0 && c.requiereAnterior)
            .map((c) => c.id),
        }
      );
      toast.success(programa ? 'Programa actualizado' : 'Programa creado');
      await onSaved();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const disponibles = cursos.filter(
    (c) => !elegidos.some((e) => e.id === c.id)
  );

  return (
    <Modal
      titulo={programa ? 'Editar programa' : 'Crear programa'}
      onClose={onClose}
    >
      <div className="max-h-[75dvh] space-y-4 overflow-y-auto pr-1">
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Nombre comercial</span>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Nombre en el certificado</span>
            <input
              value={nombreCertificado}
              onChange={(e) => setNombreCertificado(e.target.value)}
              placeholder="Si se deja vacío, el nombre comercial"
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Tipo</span>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as TipoPrograma)}
              className={estilos.campo}
            >
              {TIPOS_PROGRAMA.map(([v, t]) => (
                <option key={v} value={v} className="bg-[var(--ac-fondo)]">
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Horas totales</span>
            <input
              type="number"
              min={1}
              value={horas}
              onChange={(e) => setHoras(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>
              N° de registro del programa{' '}
              {etdh ? '(obligatorio para publicar)' : '(solo ETDH)'}
            </span>
            <input
              value={registroEtdh}
              onChange={(e) => setRegistroEtdh(e.target.value)}
              disabled={!etdh && !registroEtdh}
              placeholder={etdh ? 'Resolución o acto de registro' : '—'}
              className={`${estilos.campo} ${faltaRegistro ? 'border-red-500' : ''}`}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Tipo de certificado</span>
            <input
              value={tipoCertificado}
              onChange={(e) => setTipoCertificado(e.target.value)}
              placeholder="Certificado de aptitud ocupacional, constancia…"
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Estado</span>
            <select
              value={estado}
              onChange={(e) => setEstado(e.target.value as EstadoPrograma)}
              className={estilos.campo}
            >
              {ESTADOS.map(([v, t]) => (
                <option key={v} value={v} className="bg-[var(--ac-fondo)]">
                  {t}
                </option>
              ))}
            </select>
          </label>
        </div>
        {faltaRegistro && (
          <p className="text-xs text-red-400">
            Un programa ETDH no se puede publicar sin número de registro:
            escríbelo o guárdalo como borrador.
          </p>
        )}
        {avisoHoras({ tipo, horas: horas ? Number(horas) : null }) && (
          <p className="flex items-center gap-1 text-xs text-amber-400">
            <AlertTriangle className="size-3.5" /> Más de {HORAS_MAX_INFORMAL}{' '}
            horas como oferta informal: revisa si debe registrarse como ETDH.
          </p>
        )}
        <label className="block">
          <span className={estilos.etiqueta}>Descripción</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className={estilos.area}
          />
        </label>

        <div>
          <span className={estilos.etiqueta}>
            Cursos del programa (en orden)
          </span>
          {elegidos.length > 0 && (
            <ol className="mb-2 space-y-1 rounded-xl border border-[var(--ac-borde)] p-2">
              {elegidos.map((c, i) => (
                <li
                  key={c.id}
                  className="flex items-center gap-2 rounded-lg px-2 py-1 text-sm text-white"
                >
                  <span className="w-5 text-right text-xs text-white/40">
                    {i + 1}.
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{tituloDe(c.id)}</span>
                    {i > 0 && (
                      <label className="mt-0.5 flex items-center gap-1.5 text-[11px] text-white/50">
                        <input
                          type="checkbox"
                          checked={c.requiereAnterior}
                          onChange={(e) =>
                            setElegidos((l) =>
                              l.map((x) =>
                                x.id === c.id
                                  ? { ...x, requiereAnterior: e.target.checked }
                                  : x
                              )
                            )
                          }
                          className="size-3 accent-[var(--ac-primario)]"
                        />
                        Requiere aprobar «{tituloDe(elegidos[i - 1]!.id)}»
                      </label>
                    )}
                  </span>
                  <input
                    type="number"
                    min={1}
                    value={c.horas}
                    onChange={(e) =>
                      setElegidos((l) =>
                        l.map((x) =>
                          x.id === c.id ? { ...x, horas: e.target.value } : x
                        )
                      )
                    }
                    placeholder="horas"
                    aria-label={`Horas de ${tituloDe(c.id)}`}
                    className="h-8 w-20 rounded-lg border border-[var(--ac-borde)] bg-[var(--ac-fondo)] px-2 text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => mover(i, -1)}
                    disabled={i === 0}
                    aria-label="Subir"
                    className="rounded p-1 text-white/50 hover:text-white disabled:opacity-20"
                  >
                    <ArrowUp className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => mover(i, 1)}
                    disabled={i === elegidos.length - 1}
                    aria-label="Bajar"
                    className="rounded p-1 text-white/50 hover:text-white disabled:opacity-20"
                  >
                    <ArrowDown className="size-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setElegidos((l) => l.filter((x) => x.id !== c.id))
                    }
                    aria-label={`Quitar ${tituloDe(c.id)}`}
                    className="rounded p-1 text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ol>
          )}
          {cursos.length === 0 ? (
            <p className="text-sm text-white/40">
              La academia aún no tiene cursos.
            </p>
          ) : disponibles.length > 0 ? (
            <select
              value=""
              onChange={(e) => {
                const id = Number(e.target.value);
                if (id)
                  setElegidos((l) => [
                    ...l,
                    { id, horas: '', requiereAnterior: false },
                  ]);
              }}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                + Agregar curso…
              </option>
              {disponibles.map((c) => (
                <option
                  key={c.id}
                  value={c.id}
                  className="bg-[var(--ac-fondo)]"
                >
                  {c.title}
                </option>
              ))}
            </select>
          ) : null}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={guardando || !title.trim() || faltaRegistro}
            className={estilos.boton}
          >
            {guardando && <Loader2 className="size-4 animate-spin" />}
            Guardar
          </button>
        </div>
      </div>
    </Modal>
  );
}
