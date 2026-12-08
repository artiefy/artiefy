'use client';

import { useState } from 'react';

import Link from 'next/link';

import {
  Folder,
  Hourglass,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { toast } from 'sonner';

import {
  ConfirmarEliminar,
  enviar,
  EstadoCarga,
  estilos,
  Modal,
  useCursosAcademia,
  useDatosAcademia,
  useEducadoresAcademia,
  useEstudiantesAcademia,
} from './comun';

import type { Route } from 'next';

// Grupos de la academia: tarjetas con su curso y estudiantes; crear/editar en
// un modal (nombre, curso, educador, modalidad, horario, salón o enlace,
// periodo, cupo y selección de estudiantes). Con el grupo lleno, los demás
// quedan en lista de espera y entran solos cuando se libera un cupo.

interface Grupo {
  id: number;
  nombre: string;
  courseId: number | null;
  curso: string | null;
  educadorId: string | null;
  modalidad: 'presencial' | 'virtual' | 'mixta' | null;
  horario: string | null;
  lugar: string | null;
  cupo: number | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  estudiantes: { userId: string; name: string | null; email: string | null }[];
  // Lista de espera (en orden de llegada).
  espera?: { userId: string; name: string | null; email: string | null }[];
  // Franjas de clase (3.5): 1 = lunes … 7 = domingo.
  horarios?: Franja[];
}

interface Franja {
  dia: number;
  horaInicio: string;
  horaFin: string;
}

const DIAS_SEMANA = [
  [1, 'Lunes'],
  [2, 'Martes'],
  [3, 'Miércoles'],
  [4, 'Jueves'],
  [5, 'Viernes'],
  [6, 'Sábado'],
  [7, 'Domingo'],
] as const;

const MODALIDADES = [
  ['presencial', 'Presencial'],
  ['virtual', 'Virtual'],
  ['mixta', 'Mixta'],
] as const;

const fechaCorta = (f: string) => {
  const [a, m, d] = f.split('-').map(Number);
  return new Date(a!, (m ?? 1) - 1, d ?? 1).toLocaleDateString('es-CO', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
};

export function GruposAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/grupos`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    grupos: Grupo[];
  }>(api);
  const cursos = useCursosAcademia(slug);
  const estudiantes = useEstudiantesAcademia(slug);
  const educadores = useEducadoresAcademia(slug);
  const [editando, setEditando] = useState<Grupo | null>();
  const [borrando, setBorrando] = useState<Grupo | null>(null);
  const [busqueda, setBusqueda] = useState('');
  const [vista, setVista] = useState<'grid' | 'lista'>('grid');
  const [menuAbierto, setMenuAbierto] = useState<number | null>(null);

  const q = busqueda.trim().toLowerCase();
  const visibles = (data?.grupos ?? []).filter(
    (g) =>
      !q ||
      g.nombre.toLowerCase().includes(q) ||
      (g.curso ?? '').toLowerCase().includes(q)
  );

  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Grupos
      </h1>

      {/* Barra de controles (igual a Grupos de Artiefy) */}
      <div className="mt-4 mb-6 flex flex-wrap items-center gap-2">
        <div className="ml-auto flex items-center gap-2">
          <div className="flex items-center gap-2 rounded-lg border border-[var(--ac-borde)] bg-white/[0.04] px-3 py-1.5">
            <Search className="size-4 text-white/40" />
            <input
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
              placeholder="Buscar…"
              className="w-28 bg-transparent text-sm text-white placeholder:text-white/30 focus:outline-none sm:w-44"
            />
          </div>
          <div className="flex rounded-lg border border-[var(--ac-borde)] bg-white/[0.04] p-0.5">
            {(
              [
                ['grid', 'Vista en cuadrícula', LayoutGrid],
                ['lista', 'Vista en lista', List],
              ] as const
            ).map(([v, texto, Icono]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVista(v)}
                aria-label={texto}
                className={`rounded-md p-1.5 transition-colors ${
                  vista === v
                    ? 'bg-[var(--ac-primario)]/20 text-[var(--ac-primario)]'
                    : 'text-white/40 hover:text-white'
                }`}
              >
                <Icono className="size-4" />
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => setEditando(null)}
            disabled={!data}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 py-2 text-sm font-semibold text-[var(--ac-primario-texto)] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            <Plus className="size-4" />
            Crear
          </button>
        </div>
      </div>

      {!data ? (
        <EstadoCarga
          cargando={isLoading}
          error={error}
          sqlPendiente={sqlPendiente}
          script="academy_grupos.sql"
        />
      ) : (
        <div
          className={
            vista === 'grid'
              ? 'grid gap-3 sm:grid-cols-2'
              : 'flex flex-col gap-2'
          }
        >
          <button
            type="button"
            onClick={() => setEditando(null)}
            className={`group flex items-center justify-center gap-2 rounded-xl border border-dashed border-white/20 bg-white/[0.02] text-white/50 transition-colors hover:border-[var(--ac-primario)]/50 hover:text-[var(--ac-primario)] ${
              vista === 'grid' ? 'min-h-[132px] flex-col' : 'px-4 py-3'
            }`}
          >
            <Plus className="size-6" />
            <span className="text-sm font-medium">Crear nuevo</span>
          </button>

          {visibles.map((g) => (
            <div
              key={g.id}
              className="group relative rounded-xl border border-[var(--ac-borde)] bg-white/[0.03] transition-colors hover:border-[var(--ac-primario)]/40 hover:bg-white/[0.05]"
            >
              <div className="absolute top-2 right-2 z-20">
                <button
                  type="button"
                  onClick={() =>
                    setMenuAbierto((actual) => (actual === g.id ? null : g.id))
                  }
                  aria-label={`Acciones del grupo ${g.nombre}`}
                  aria-haspopup="menu"
                  aria-expanded={menuAbierto === g.id}
                  className="inline-flex size-8 items-center justify-center rounded-lg text-white/45 transition-colors hover:bg-white/10 hover:text-white"
                >
                  <MoreHorizontal className="size-4" />
                </button>
                {menuAbierto === g.id && (
                  <div
                    role="menu"
                    className="absolute top-9 right-0 w-44 rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-1.5 shadow-2xl shadow-black/40"
                  >
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuAbierto(null);
                        setEditando(g);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-white/80 transition-colors hover:bg-white/10 hover:text-white"
                    >
                      <Pencil className="size-4" />
                      Editar
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuAbierto(null);
                        setBorrando(g);
                      }}
                      className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm text-red-400 transition-colors hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 className="size-4" />
                      Eliminar
                    </button>
                  </div>
                )}
              </div>
              {/* Como en Artiefy: la tarjeta abre la planilla del grupo. */}
              <Link
                href={
                  `/dashboard/super-admin/estudiantes/grupos/${g.id}` as Route
                }
                className="block w-full p-4 text-left"
              >
                <div className="mb-3 flex items-start justify-between gap-2 pr-8">
                  <span className="inline-flex size-10 items-center justify-center rounded-xl border border-[var(--ac-borde)] bg-white/[0.04] text-[var(--ac-primario)]">
                    <Folder className="size-5" />
                  </span>
                </div>
                <h3 className="font-semibold text-white group-hover:text-[var(--ac-primario)]">
                  {g.nombre}
                </h3>
                <p className="mt-0.5 text-xs text-white/45">
                  {g.curso ?? 'Sin curso'}
                  {g.educadorId &&
                    ` · ${educadores.find((e) => e.id === g.educadorId)?.name ?? 'Educador'}`}
                </p>
                {(g.horario ?? g.fechaInicio) && (
                  <p className="mt-0.5 text-xs text-white/45">
                    {[
                      g.horario,
                      g.fechaInicio &&
                        `${fechaCorta(g.fechaInicio)}${g.fechaFin ? ` – ${fechaCorta(g.fechaFin)}` : ''}`,
                    ]
                      .filter(Boolean)
                      .join(' · ')}
                  </p>
                )}
                <div className="mt-3 flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 text-xs ${
                      g.cupo != null && g.estudiantes.length >= g.cupo
                        ? 'text-amber-300'
                        : 'text-white/50'
                    }`}
                    title={g.cupo != null ? 'Estudiantes / cupo' : undefined}
                  >
                    <Users className="size-3.5" />
                    {g.estudiantes.length}
                    {g.cupo != null && ` / ${g.cupo}`}
                  </span>
                  {!!g.espera?.length && (
                    <span
                      className="inline-flex items-center gap-1 text-xs text-amber-300"
                      title="Estudiantes en lista de espera"
                    >
                      <Hourglass className="size-3.5" />
                      {g.espera.length} en espera
                    </span>
                  )}
                  {g.modalidad && (
                    <span className="rounded-full border border-white/15 px-2 py-0.5 text-[11px] text-white/60">
                      {MODALIDADES.find(([v]) => v === g.modalidad)?.[1]}
                    </span>
                  )}
                  {g.curso && (
                    <span className="rounded-full border border-[var(--ac-primario)]/30 bg-[var(--ac-primario)]/10 px-2 py-0.5 text-[11px] text-[var(--ac-primario)]">
                      {g.curso}
                    </span>
                  )}
                </div>
              </Link>
            </div>
          ))}

          {visibles.length === 0 && data.grupos.length > 0 && (
            <div className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50 sm:col-span-2">
              Ningún grupo coincide con la búsqueda.
            </div>
          )}
        </div>
      )}

      {editando !== undefined && (
        <FormularioGrupo
          api={api}
          grupo={editando}
          cursos={cursos}
          estudiantes={estudiantes}
          educadores={educadores}
          onClose={() => setEditando(undefined)}
          onSaved={async () => {
            setEditando(undefined);
            await mutate();
          }}
        />
      )}
      {borrando && (
        <ConfirmarEliminar
          titulo="Eliminar grupo"
          texto={
            <>
              ¿Eliminar el grupo{' '}
              <span className="font-semibold text-white">
                “{borrando.nombre}”
              </span>
              ? Los estudiantes siguen matriculados en el curso.
            </>
          }
          onClose={() => setBorrando(null)}
          onConfirmar={async () => {
            try {
              await enviar(`${api}/${borrando.id}`, 'DELETE');
              toast.success('Grupo eliminado');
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

/** Lista de casillas con buscador para elegir cuentas. */
export function SelectorCuentas({
  cuentas,
  seleccion,
  onChange,
  vacio,
}: {
  cuentas: { id: string; name: string; email: string }[];
  seleccion: string[];
  onChange: (ids: string[]) => void;
  vacio: string;
}) {
  const [q, setQ] = useState('');
  const t = q.trim().toLowerCase();
  const visibles = cuentas.filter(
    (c) =>
      !t ||
      c.name.toLowerCase().includes(t) ||
      c.email.toLowerCase().includes(t)
  );
  if (cuentas.length === 0) {
    return <p className="text-sm text-white/40">{vacio}</p>;
  }
  return (
    <div className="space-y-2">
      <label className="relative block">
        <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-white/40" />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar…"
          className={`${estilos.campo} pl-9`}
        />
      </label>
      <div className="max-h-56 space-y-1 overflow-y-auto rounded-xl border border-[var(--ac-borde)] p-2">
        {visibles.map((c) => (
          <label
            key={c.id}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm text-white hover:bg-white/5"
          >
            <input
              type="checkbox"
              checked={seleccion.includes(c.id)}
              onChange={(e) =>
                onChange(
                  e.target.checked
                    ? [...seleccion, c.id]
                    : seleccion.filter((id) => id !== c.id)
                )
              }
              className="accent-[var(--ac-primario)]"
            />
            <span className="min-w-0 flex-1 truncate">
              {c.name}
              <span className="ml-2 text-xs text-white/40">{c.email}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="text-xs text-white/50">{seleccion.length} seleccionados</p>
    </div>
  );
}

function FormularioGrupo({
  api,
  grupo,
  cursos,
  estudiantes,
  educadores,
  onClose,
  onSaved,
}: {
  api: string;
  grupo: Grupo | null;
  cursos: { id: number; title: string }[];
  estudiantes: { id: string; name: string; email: string }[];
  educadores: { id: string; name: string; email: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [educadorId, setEducadorId] = useState(grupo?.educadorId ?? '');
  const [modalidad, setModalidad] = useState<string>(grupo?.modalidad ?? '');
  const [horario, setHorario] = useState(grupo?.horario ?? '');
  const [lugar, setLugar] = useState(grupo?.lugar ?? '');
  const [cupo, setCupo] = useState(
    grupo?.cupo != null ? String(grupo.cupo) : ''
  );
  const [fechaInicio, setFechaInicio] = useState(grupo?.fechaInicio ?? '');
  const [fechaFin, setFechaFin] = useState(grupo?.fechaFin ?? '');
  const [nombre, setNombre] = useState(grupo?.nombre ?? '');
  const [courseId, setCourseId] = useState<string>(
    grupo?.courseId != null ? String(grupo.courseId) : ''
  );
  const [userIds, setUserIds] = useState<string[]>(
    grupo?.estudiantes.map((e) => e.userId) ?? []
  );
  const [espera, setEspera] = useState(grupo?.espera ?? []);
  const [franjas, setFranjas] = useState<Franja[]>(grupo?.horarios ?? []);
  const [guardando, setGuardando] = useState(false);
  const previos = new Set(grupo?.estudiantes.map((e) => e.userId) ?? []);
  const cupoN = cupo ? Number(cupo) : null;
  // Quien ya estaba conserva su cupo: sobran los últimos nuevos.
  const siguen = userIds.filter((u) => previos.has(u)).length;
  const sobran = cupoN != null ? Math.max(0, userIds.length - cupoN) : 0;
  const cupoBajo = cupoN != null && siguen > cupoN;

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = (await enviar(
        grupo ? `${api}/${grupo.id}` : api,
        grupo ? 'PATCH' : 'POST',
        {
          nombre,
          courseId: courseId || null,
          educadorId: educadorId || null,
          modalidad: modalidad || null,
          horario,
          lugar,
          cupo: cupo || null,
          fechaInicio: fechaInicio || null,
          fechaFin: fechaFin || null,
          userIds,
          esperaIds: espera.map((e) => e.userId),
          horarios: franjas,
        }
      )) as { enEspera?: number; promovidos?: number };
      const avisos = [
        r.enEspera && `${r.enEspera} quedaron en lista de espera.`,
        r.promovidos &&
          `${r.promovidos} entraron desde la lista de espera y se les avisó.`,
      ].filter(Boolean);
      toast.success(
        grupo ? 'Grupo actualizado' : 'Grupo creado',
        avisos.length ? { description: avisos.join(' ') } : undefined
      );
      await onSaved();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo={grupo ? 'Editar grupo' : 'Crear grupo'} onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className={estilos.etiqueta}>Nombre</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            className={estilos.campo}
          />
        </label>
        <label className="block">
          <span className={estilos.etiqueta}>Curso</span>
          <select
            value={courseId}
            onChange={(e) => setCourseId(e.target.value)}
            className={estilos.campo}
          >
            <option value="" className="bg-[var(--ac-fondo)]">
              Sin curso
            </option>
            {cursos.map((c) => (
              <option key={c.id} value={c.id} className="bg-[var(--ac-fondo)]">
                {c.title}
              </option>
            ))}
          </select>
          {courseId && (
            <span className="mt-1 block text-xs text-white/50">
              Los estudiantes del grupo quedan matriculados en este curso.
            </span>
          )}
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Educador</span>
            <select
              value={educadorId}
              onChange={(e) => setEducadorId(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Sin educador
              </option>
              {educadores.map((e) => (
                <option
                  key={e.id}
                  value={e.id}
                  className="bg-[var(--ac-fondo)]"
                >
                  {e.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Modalidad</span>
            <select
              value={modalidad}
              onChange={(e) => setModalidad(e.target.value)}
              className={estilos.campo}
            >
              <option value="" className="bg-[var(--ac-fondo)]">
                Sin definir
              </option>
              {MODALIDADES.map(([v, t]) => (
                <option key={v} value={v} className="bg-[var(--ac-fondo)]">
                  {t}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Horario</span>
            <input
              value={horario}
              onChange={(e) => setHorario(e.target.value)}
              placeholder="Sábados 7:30 a. m. – 1:00 p. m."
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>
              {modalidad === 'virtual' ? 'Enlace de clase' : 'Salón o enlace'}
            </span>
            <input
              value={lugar}
              onChange={(e) => setLugar(e.target.value)}
              placeholder={
                modalidad === 'virtual' ? 'https://meet…' : 'Salón 204'
              }
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Inicio</span>
            <input
              type="date"
              value={fechaInicio}
              onChange={(e) => setFechaInicio(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Fin</span>
            <input
              type="date"
              value={fechaFin}
              min={fechaInicio || undefined}
              onChange={(e) => setFechaFin(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <div className="sm:col-span-2">
            <span className={estilos.etiqueta}>
              Horario de clases (para el calendario y los choques)
            </span>
            <div className="space-y-2">
              {franjas.map((f, i) => (
                <div key={i} className="flex flex-wrap items-center gap-2">
                  <select
                    value={f.dia}
                    onChange={(e) =>
                      setFranjas((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, dia: Number(e.target.value) } : x
                        )
                      )
                    }
                    className={`${estilos.campo} w-36`}
                  >
                    {DIAS_SEMANA.map(([v, t]) => (
                      <option
                        key={v}
                        value={v}
                        className="bg-[var(--ac-fondo)]"
                      >
                        {t}
                      </option>
                    ))}
                  </select>
                  <input
                    type="time"
                    value={f.horaInicio}
                    onChange={(e) =>
                      setFranjas((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, horaInicio: e.target.value } : x
                        )
                      )
                    }
                    className={`${estilos.campo} w-32`}
                  />
                  <span className="text-xs text-white/50">a</span>
                  <input
                    type="time"
                    value={f.horaFin}
                    onChange={(e) =>
                      setFranjas((l) =>
                        l.map((x, j) =>
                          j === i ? { ...x, horaFin: e.target.value } : x
                        )
                      )
                    }
                    className={`${estilos.campo} w-32`}
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setFranjas((l) => l.filter((_, j) => j !== i))
                    }
                    aria-label="Quitar franja"
                    className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                </div>
              ))}
              <button
                type="button"
                onClick={() =>
                  setFranjas((l) => [
                    ...l,
                    { dia: 6, horaInicio: '08:00', horaFin: '12:00' },
                  ])
                }
                className="text-xs font-semibold text-[var(--ac-primario)] hover:underline"
              >
                + Agregar día de clase
              </button>
            </div>
          </div>
          <label className="block">
            <span className={estilos.etiqueta}>Cupo máximo</span>
            <input
              type="number"
              min={1}
              value={cupo}
              onChange={(e) => setCupo(e.target.value)}
              placeholder="Sin límite"
              className={estilos.campo}
            />
          </label>
        </div>
        <div>
          <span className={estilos.etiqueta}>
            Estudiantes
            {cupo && (
              <span
                className={
                  userIds.length > Number(cupo)
                    ? 'ml-1 text-amber-300'
                    : 'ml-1 text-white/50'
                }
              >
                ({userIds.length} de {cupo})
              </span>
            )}
          </span>
          <SelectorCuentas
            cuentas={estudiantes}
            seleccion={userIds}
            onChange={setUserIds}
            vacio="La academia aún no tiene estudiantes."
          />
          {cupoBajo ? (
            <p className="mt-1 text-xs text-red-300">
              El cupo es menor que los {siguen} estudiantes que ya están en el
              grupo. Sube el cupo o quita estudiantes.
            </p>
          ) : (
            sobran > 0 && (
              <p className="mt-1 text-xs text-amber-300">
                El grupo está lleno: los {sobran} últimos seleccionados quedan
                en lista de espera.
              </p>
            )
          )}
        </div>
        {espera.length > 0 && (
          <div>
            <span className={estilos.etiqueta}>
              Lista de espera ({espera.length})
            </span>
            <ol className="space-y-1 rounded-xl border border-[var(--ac-borde)] p-2">
              {espera.map((e, i) => (
                <li
                  key={e.userId}
                  className="flex items-center gap-2 px-2 py-1 text-sm text-white"
                >
                  <span className="w-5 text-right text-xs text-white/40">
                    {i + 1}.
                  </span>
                  <span className="min-w-0 flex-1 truncate">
                    {e.name ?? e.email ?? e.userId}
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setEspera((l) => l.filter((x) => x.userId !== e.userId))
                    }
                    aria-label={`Sacar a ${e.name ?? 'estudiante'} de la lista de espera`}
                    className="rounded p-1 text-white/50 hover:bg-white/10 hover:text-white"
                  >
                    <X className="size-4" />
                  </button>
                </li>
              ))}
            </ol>
            <p className="mt-1 text-xs text-white/50">
              Cuando se libera un cupo entra el primero y se le avisa por
              correo.
            </p>
          </div>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={guardando || !nombre.trim() || cupoBajo}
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
