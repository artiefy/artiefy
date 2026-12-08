'use client';

import { useState } from 'react';

import {
  EstadoCarga,
  estilos,
  useDatosAcademia,
  useEducadoresAcademia,
} from './comun';

// Estudiantes › Calendario (3.5): la semana con las franjas de clase de los
// grupos, filtrable por educador, grupo o estudiante. Las franjas se
// definen en cada grupo; al guardarlas se rechazan los choques de educador
// o salón.

interface Grupo {
  id: number;
  nombre: string;
  curso: string | null;
  educadorId: string | null;
  lugar: string | null;
  modalidad: string | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  horarios?: { dia: number; horaInicio: string; horaFin: string }[];
  estudiantes: { userId: string; name: string | null; email: string | null }[];
}

const DIAS = [
  'Lunes',
  'Martes',
  'Miércoles',
  'Jueves',
  'Viernes',
  'Sábado',
  'Domingo',
];

export function CalendarioAcademia({ slug }: { slug: string }) {
  const { data, error, isLoading, sqlPendiente } = useDatosAcademia<{
    grupos: Grupo[];
  }>(`/api/academia/${slug}/grupos`);
  const educadores = useEducadoresAcademia(slug);
  const [educador, setEducador] = useState('');
  const [grupo, setGrupo] = useState('');
  const [estudiante, setEstudiante] = useState('');

  const grupos = data?.grupos ?? [];
  const estudiantes = [
    ...new Map(
      grupos
        .flatMap((g) => g.estudiantes)
        .map((e) => [e.userId, e.name ?? e.email ?? e.userId])
    ),
  ].sort((a, b) => a[1].localeCompare(b[1]));
  const visibles = grupos.filter(
    (g) =>
      (!educador || g.educadorId === educador) &&
      (!grupo || String(g.id) === grupo) &&
      (!estudiante || g.estudiantes.some((e) => e.userId === estudiante))
  );
  const bloques = visibles.flatMap((g) =>
    (g.horarios ?? []).map((h) => ({ ...h, grupo: g }))
  );
  const nombreEducador = (id: string | null) =>
    educadores.find((e) => e.id === id)?.name ?? 'Sin educador';

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Calendario
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Franjas de clase de los grupos. Se definen al editar cada grupo; un
        mismo educador o salón no puede quedar en dos grupos a la misma hora.
      </p>
      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <select
          value={educador}
          onChange={(e) => setEducador(e.target.value)}
          className={estilos.campo}
        >
          <option value="" className="bg-[var(--ac-fondo)]">
            Todos los educadores
          </option>
          {educadores.map((e) => (
            <option key={e.id} value={e.id} className="bg-[var(--ac-fondo)]">
              {e.name}
            </option>
          ))}
        </select>
        <select
          value={grupo}
          onChange={(e) => setGrupo(e.target.value)}
          className={estilos.campo}
        >
          <option value="" className="bg-[var(--ac-fondo)]">
            Todos los grupos
          </option>
          {grupos.map((g) => (
            <option key={g.id} value={g.id} className="bg-[var(--ac-fondo)]">
              {g.nombre}
            </option>
          ))}
        </select>
        <select
          value={estudiante}
          onChange={(e) => setEstudiante(e.target.value)}
          className={estilos.campo}
        >
          <option value="" className="bg-[var(--ac-fondo)]">
            Todos los estudiantes
          </option>
          {estudiantes.map(([id, nombre]) => (
            <option key={id} value={id} className="bg-[var(--ac-fondo)]">
              {nombre}
            </option>
          ))}
        </select>
      </div>

      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_grupos.sql"
          />
        ) : (
          <div className="grid gap-2 md:grid-cols-7">
            {DIAS.map((dia, i) => {
              const delDia = bloques
                .filter((b) => b.dia === i + 1)
                .sort((a, b) => a.horaInicio.localeCompare(b.horaInicio));
              return (
                <div
                  key={dia}
                  className="min-h-32 rounded-xl border border-[var(--ac-borde)] bg-white/[0.03] p-2"
                >
                  <p className="mb-2 text-center text-xs font-semibold text-white/70 uppercase">
                    {dia}
                  </p>
                  <div className="space-y-1.5">
                    {delDia.map((b, k) => (
                      <div
                        key={`${b.grupo.id}-${k}`}
                        className="rounded-lg border border-[var(--ac-primario)]/30 bg-[var(--ac-primario)]/10 p-2 text-xs"
                      >
                        <p className="font-semibold text-[var(--ac-primario)]">
                          {b.horaInicio}–{b.horaFin}
                        </p>
                        <p className="text-white">{b.grupo.nombre}</p>
                        {b.grupo.curso && (
                          <p className="text-white/60">{b.grupo.curso}</p>
                        )}
                        <p className="text-white/50">
                          {nombreEducador(b.grupo.educadorId)}
                          {b.grupo.lugar && ` · ${b.grupo.lugar}`}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
        {data && bloques.length === 0 && (
          <p className="mt-4 text-center text-sm text-white/50">
            No hay franjas de clase con esos filtros. Agrégalas al editar cada
            grupo.
          </p>
        )}
      </div>
    </div>
  );
}
