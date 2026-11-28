'use client';

import { useState } from 'react';

import Link from 'next/link';

import { ArrowLeft, CalendarPlus, Loader2, Trash2, X } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import { cn } from '~/lib/utils';

import type { Route } from 'next';

// Planilla de asistencia de un grupo de la academia, como la de Artiefy:
// encabezado con los datos del curso, una fila por estudiante, una columna
// vertical por fecha y la marca que se cambia con un clic
// (vacío → X presente → A ausente → T tarde → E excusa → vacío).

type Estado = 'presente' | 'ausente' | 'tarde' | 'excusa';

interface Planilla {
  grupo: {
    id: number;
    nombre: string;
    curso: string | null;
    educador: string | null;
    horario: string | null;
    espacio: string | null;
  };
  miembros: {
    userId: string;
    nombre: string;
    email: string | null;
    documento: string | null;
    telefono: string | null;
  }[];
  sesiones: { id: number; fecha: string; titulo: string | null }[];
  asistencia: Record<number, Record<string, Estado>>;
}

const MARCA: Record<Estado, { letra: string; clase: string }> = {
  presente: { letra: 'X', clase: 'text-white' },
  ausente: { letra: 'A', clase: 'text-red-400' },
  tarde: { letra: 'T', clase: 'text-amber-300' },
  excusa: { letra: 'E', clase: 'text-sky-300' },
};
const CICLO: (Estado | null)[] = [
  null,
  'presente',
  'ausente',
  'tarde',
  'excusa',
];

const fechaCorta = (f: string) => {
  const [, m, d] = f.split('-');
  return `${Number(d)}/${Number(m)}`;
};

const th =
  'border border-white/10 bg-[var(--ac-superficie)] px-2 py-2 text-left text-xs font-semibold text-white';
const td = 'border border-white/10 px-2 py-1.5 text-xs text-white/80';

export function PlanillaGrupoAcademia({
  slug,
  grupoId,
}: {
  slug: string;
  grupoId: number;
}) {
  const api = `/api/academia/${slug}/grupos/${grupoId}/planilla`;
  const { data, error, mutate } = useSWR(api, async (url: string) => {
    const res = await fetch(url);
    const j = (await res.json().catch(() => ({}))) as Planilla & {
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar la planilla');
    return j;
  });
  const [nuevaFecha, setNuevaFecha] = useState('');
  const [agregando, setAgregando] = useState(false);
  const [borrarSesion, setBorrarSesion] = useState<number | null>(null);

  const pedir = async (metodo: string, url: string, body?: unknown) => {
    const res = await fetch(url, {
      method: metodo,
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    });
    const j = (await res.json().catch(() => ({}))) as { error?: string };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo guardar');
  };

  const marcar = async (sesionId: number, userId: string) => {
    if (!data) return;
    const actual = data.asistencia[sesionId]?.[userId] ?? null;
    const siguiente = CICLO[(CICLO.indexOf(actual) + 1) % CICLO.length]!;
    // Optimista: se pinta ya y se guarda detrás.
    void mutate(
      {
        ...data,
        asistencia: {
          ...data.asistencia,
          [sesionId]: Object.fromEntries(
            Object.entries({
              ...(data.asistencia[sesionId] ?? {}),
              [userId]: siguiente,
            }).filter(([, v]) => v != null)
          ) as Record<string, Estado>,
        },
      },
      { revalidate: false }
    );
    try {
      await pedir('PUT', api, { sesionId, userId, estado: siguiente });
    } catch (e) {
      toast.error((e as Error).message);
      void mutate();
    }
  };

  const agregarFecha = async () => {
    setAgregando(true);
    try {
      await pedir('POST', api, { fecha: nuevaFecha });
      setNuevaFecha('');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAgregando(false);
    }
  };

  const quitarFecha = async (id: number) => {
    try {
      await pedir('DELETE', `${api}?sesionId=${id}`);
      setBorrarSesion(null);
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  if (error) {
    return (
      <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-300">
        {(error as Error).message}
      </p>
    );
  }
  if (!data) {
    return <Loader2 className="size-6 animate-spin text-white/50" />;
  }

  const { grupo, miembros, sesiones, asistencia } = data;
  const porcentaje = (userId: string) => {
    if (sesiones.length === 0) return null;
    const asistio = sesiones.filter((s) => {
      const e = asistencia[s.id]?.[userId];
      return e === 'presente' || e === 'tarde' || e === 'excusa';
    }).length;
    return Math.round((asistio / sesiones.length) * 100);
  };
  const dato = (etiqueta: string, valor: string | null) => (
    <div className="flex items-baseline gap-2">
      <span className="w-24 shrink-0 text-[11px] font-semibold text-white/50 uppercase">
        {etiqueta}
      </span>
      <span className="text-sm text-white">{valor ?? '—'}</span>
    </div>
  );

  return (
    <div className="space-y-4">
      <Link
        href={'/dashboard/super-admin/estudiantes/grupos' as Route}
        className="inline-flex items-center gap-2 text-white hover:opacity-80"
      >
        <ArrowLeft className="size-5" />
        <span className="text-2xl font-bold">{grupo.nombre}</span>
        <span className="text-sm text-white/50">
          {miembros.length} estudiantes
        </span>
      </Link>

      <div className="grid gap-2 rounded-2xl border border-white/10 bg-[var(--ac-superficie)] p-4 sm:grid-cols-2">
        {dato('Curso', grupo.curso)}
        {dato('Educador', grupo.educador)}
        {dato('Horario', grupo.horario)}
        {dato('Espacio', grupo.espacio)}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <input
          type="date"
          value={nuevaFecha}
          onChange={(e) => setNuevaFecha(e.target.value)}
          className="h-9 rounded-lg border border-white/15 bg-[var(--ac-superficie)] px-3 text-sm text-white [color-scheme:inherit]"
        />
        <button
          type="button"
          disabled={!nuevaFecha || agregando}
          onClick={() => void agregarFecha()}
          className="inline-flex h-9 items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
        >
          {agregando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <CalendarPlus className="size-4" />
          )}
          Agregar fecha
        </button>
        <span className="text-xs text-white/50">
          Clic en una casilla: X presente · A ausente · T tarde · E excusa
        </span>
      </div>

      {miembros.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/50">
          Este grupo no tiene estudiantes. Agrégalos desde la lista de grupos.
        </p>
      ) : (
        <div className="scrollbar-academia overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className={cn(th, 'w-10 text-center')}>No.</th>
                <th className={th}># Identidad</th>
                <th className={cn(th, 'sticky left-0 z-10 min-w-48')}>
                  Nombre
                </th>
                <th className={th}>Correo</th>
                <th className={th}>Celular</th>
                {sesiones.map((s) => (
                  <th
                    key={s.id}
                    className={cn(th, 'relative h-[110px] w-[34px] p-0')}
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setBorrarSesion(borrarSesion === s.id ? null : s.id)
                      }
                      title={s.titulo ?? s.fecha}
                      className="flex size-full items-end justify-center pb-2"
                    >
                      <span className="rotate-180 text-xs font-semibold [writing-mode:vertical-rl]">
                        {fechaCorta(s.fecha)}
                      </span>
                    </button>
                    {borrarSesion === s.id && (
                      <div className="absolute top-1 left-1/2 z-20 flex -translate-x-1/2 gap-1 rounded-lg border border-white/15 bg-[var(--ac-fondo)] p-1 shadow-xl">
                        <button
                          type="button"
                          onClick={() => void quitarFecha(s.id)}
                          title="Quitar fecha"
                          className="rounded p-1 text-red-400 hover:bg-red-500/15"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setBorrarSesion(null)}
                          title="Cancelar"
                          className="rounded p-1 text-white/60 hover:bg-white/10"
                        >
                          <X className="size-3.5" />
                        </button>
                      </div>
                    )}
                  </th>
                ))}
                <th className={cn(th, 'text-center')}>% Asist.</th>
              </tr>
            </thead>
            <tbody>
              {miembros.map((m, i) => {
                const pct = porcentaje(m.userId);
                return (
                  <tr key={m.userId} className="hover:bg-white/[0.03]">
                    <td className={cn(td, 'text-center text-white/50')}>
                      {i + 1}
                    </td>
                    <td className={td}>{m.documento ?? ''}</td>
                    <td
                      className={cn(
                        td,
                        'sticky left-0 z-10 bg-[var(--ac-fondo)] font-medium text-white'
                      )}
                    >
                      {m.nombre}
                    </td>
                    <td className={td}>{m.email ?? ''}</td>
                    <td className={td}>{m.telefono ?? ''}</td>
                    {sesiones.map((s) => {
                      const e = asistencia[s.id]?.[m.userId];
                      return (
                        <td key={s.id} className={cn(td, 'p-0 text-center')}>
                          <button
                            type="button"
                            onClick={() => void marcar(s.id, m.userId)}
                            className={cn(
                              'h-8 w-full text-sm font-bold hover:bg-white/10',
                              e ? MARCA[e].clase : 'text-white/20'
                            )}
                            aria-label={`Asistencia de ${m.nombre} el ${s.fecha}`}
                          >
                            {e ? MARCA[e].letra : '·'}
                          </button>
                        </td>
                      );
                    })}
                    <td
                      className={cn(
                        td,
                        'text-center font-semibold',
                        pct == null
                          ? 'text-white/30'
                          : pct >= 80
                            ? 'text-emerald-400'
                            : pct >= 60
                              ? 'text-amber-300'
                              : 'text-red-400'
                      )}
                    >
                      {pct == null ? '—' : `${pct}%`}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
