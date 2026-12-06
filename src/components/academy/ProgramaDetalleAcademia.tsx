'use client';

import { useState } from 'react';

import Link from 'next/link';

import {
  BookOpen,
  ChevronRight,
  GraduationCap,
  Layers,
  Loader2,
  Pencil,
  UserPlus,
  Users,
} from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import {
  enviar,
  Modal,
  useCursosAcademia,
  useEstudiantesAcademia,
} from './seccion/comun';
import { SelectorCuentas } from './seccion/GruposAcademia';
import {
  type EstadoPrograma,
  FormularioPrograma,
  type TipoPrograma,
} from './seccion/ProgramasAcademia';

import type { Route } from 'next';

// Detalle de un programa para el super-admin de la academia (como el de
// Artiefy): ficha con estadísticas, materias (sus cursos) con educador,
// clases y estudiantes, matricular estudiantes en todo el programa y la
// lista de sus estudiantes.

interface Detalle {
  programa: {
    id: number;
    title: string;
    description: string | null;
    isActive: boolean;
    nombreCertificado: string | null;
    tipo: TipoPrograma;
    horas: number | null;
    registroEtdh: string | null;
    tipoCertificado: string | null;
    estado: EstadoPrograma;
    createdAt: string;
  };
  materias: {
    id: number;
    title: string;
    coverImageKey: string | null;
    isActive: boolean;
    educador: string | null;
    horas: number | null;
    clases: number;
    estudiantes: number;
  }[];
  estudiantes: {
    userId: string;
    nombre: string;
    email: string | null;
    cursos: number;
  }[];
}

export function ProgramaDetalleAcademia({
  slug,
  programaId,
}: {
  slug: string;
  programaId: number;
}) {
  const api = `/api/academia/${slug}/programas/${programaId}/detalle`;
  const { data, error, mutate } = useSWR(api, async (url: string) => {
    const res = await fetch(url);
    const j = (await res.json().catch(() => ({}))) as Detalle & {
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar el programa');
    return j;
  });
  const cursos = useCursosAcademia(slug);
  const todos = useEstudiantesAcademia(slug);
  const [editando, setEditando] = useState(false);
  const [matriculando, setMatriculando] = useState(false);
  const [seleccion, setSeleccion] = useState<string[]>([]);
  const [guardando, setGuardando] = useState(false);

  if (error) {
    return (
      <p className="rounded-2xl border border-red-500/30 bg-red-500/10 p-6 text-sm text-red-300">
        {(error as Error).message}
      </p>
    );
  }
  if (!data) return <Loader2 className="size-6 animate-spin text-white/50" />;

  const { programa, materias, estudiantes } = data;
  const yaEstan = new Set(estudiantes.map((e) => e.userId));
  const matricular = async () => {
    setGuardando(true);
    try {
      await enviar(api, 'POST', { userIds: seleccion });
      toast.success('Estudiantes matriculados en el programa');
      setMatriculando(false);
      setSeleccion([]);
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };
  const stats = [
    { label: 'Materias', value: materias.length, icon: BookOpen },
    { label: 'Estudiantes', value: estudiantes.length, icon: Users },
    {
      label: 'Clases',
      value: materias.reduce((t, m) => t + m.clases, 0),
      icon: GraduationCap,
    },
  ];

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-2 text-sm">
        <Link
          href={'/dashboard/super-admin' as Route}
          className="text-[var(--ac-primario)] hover:opacity-80"
        >
          Inicio
        </Link>
        <ChevronRight className="size-4 text-white/40" />
        <Link
          href={'/dashboard/super-admin/programas' as Route}
          className="text-[var(--ac-primario)] hover:opacity-80"
        >
          Programas
        </Link>
        <ChevronRight className="size-4 text-white/40" />
        <span className="text-white/60">Detalles</span>
      </nav>

      {/* Ficha */}
      <section className="rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-5 sm:p-8">
        <div className="flex flex-wrap items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-[var(--ac-primario)]/15 text-[var(--ac-primario)]">
            <Layers className="size-7" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-white/50 uppercase">
              Programa
            </p>
            <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
              {programa.title}
            </h1>
            <span
              className={`mt-2 inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                programa.isActive
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'bg-white/10 text-white/50'
              }`}
            >
              {programa.isActive ? 'Activo' : 'Inactivo'}
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setEditando(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-[var(--ac-borde)] px-4 text-sm text-white hover:bg-white/5"
            >
              <Pencil className="size-4" /> Editar
            </button>
            <button
              type="button"
              onClick={() => setMatriculando(true)}
              disabled={materias.length === 0}
              className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
            >
              <UserPlus className="size-4" /> Matricular estudiantes
            </button>
          </div>
        </div>
        {programa.description && (
          <p className="mt-5 max-w-3xl text-sm whitespace-pre-line text-white/70">
            {programa.description}
          </p>
        )}
        <div className="mt-6 grid max-w-xl grid-cols-3 gap-3">
          {stats.map(({ label, value, icon: Icono }) => (
            <div
              key={label}
              className="rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-fondo)]/50 p-3 text-center"
            >
              <Icono className="mx-auto mb-1 size-4 text-[var(--ac-primario)]" />
              <p className="text-xl font-bold text-white">{value}</p>
              <p className="text-xs text-white/50">{label}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Materias */}
      <section>
        <h2 className="mb-3 text-xl font-bold text-white">
          Materias del programa
        </h2>
        {materias.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/50">
            Este programa aún no tiene cursos. Agrégalos con “Editar”.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {materias.map((m) => (
              <Link
                key={m.id}
                href={`/dashboard/super-admin/cursos/${m.id}` as Route}
                className={`group overflow-hidden rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] transition hover:-translate-y-1 hover:border-[var(--ac-primario)]/50 ${
                  m.isActive ? '' : 'opacity-60'
                }`}
              >
                <div className="aspect-video bg-[var(--ac-fondo)]">
                  {m.coverImageKey ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={`${process.env.NEXT_PUBLIC_AWS_S3_URL}/${m.coverImageKey}`}
                      alt={m.title}
                      className="size-full object-cover"
                    />
                  ) : (
                    <div className="flex size-full items-center justify-center">
                      <BookOpen className="size-8 text-[var(--ac-primario)]/50" />
                    </div>
                  )}
                </div>
                <div className="space-y-1 p-4">
                  <h3 className="line-clamp-2 font-semibold text-white group-hover:text-[var(--ac-primario)]">
                    {m.title}
                  </h3>
                  <p className="text-xs text-white/50">
                    {m.educador ?? 'Sin educador'}
                  </p>
                  <p className="flex gap-3 pt-1 text-xs text-white/60">
                    <span>{m.clases} clases</span>
                    <span>{m.estudiantes} estudiantes</span>
                  </p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* Estudiantes */}
      <section>
        <h2 className="mb-3 text-xl font-bold text-white">
          Estudiantes del programa ({estudiantes.length})
        </h2>
        {estudiantes.length === 0 ? (
          <p className="rounded-2xl border border-dashed border-white/15 p-8 text-center text-sm text-white/50">
            Nadie está matriculado todavía en los cursos del programa.
          </p>
        ) : (
          <div className="overflow-x-auto rounded-2xl border border-[var(--ac-borde)]">
            <table className="w-full text-sm">
              <thead className="bg-[var(--ac-superficie)] text-left text-xs text-white/50 uppercase">
                <tr>
                  <th className="px-4 py-3">Estudiante</th>
                  <th className="px-4 py-3">Correo</th>
                  <th className="px-4 py-3 text-center">Materias</th>
                </tr>
              </thead>
              <tbody>
                {estudiantes.map((e) => (
                  <tr key={e.userId} className="border-t border-white/5">
                    <td className="px-4 py-2.5 font-medium text-white">
                      {e.nombre}
                    </td>
                    <td className="px-4 py-2.5 text-white/60">
                      {e.email ?? ''}
                    </td>
                    <td className="px-4 py-2.5 text-center text-white/80">
                      {e.cursos} de {materias.length}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {editando && (
        <FormularioPrograma
          api={`/api/academia/${slug}/programas`}
          programa={{
            ...programa,
            cursos: materias.map((m) => ({
              id: m.id,
              title: m.title,
              horas: m.horas,
            })),
          }}
          cursos={cursos}
          onClose={() => setEditando(false)}
          onSaved={async () => {
            setEditando(false);
            await mutate();
          }}
        />
      )}

      {matriculando && (
        <Modal
          titulo="Matricular estudiantes al programa"
          onClose={() => setMatriculando(false)}
        >
          <div className="space-y-4 p-5">
            <p className="text-sm text-white/60">
              Quedan matriculados en los {materias.length} cursos del programa.
            </p>
            <SelectorCuentas
              cuentas={todos.filter((c) => !yaEstan.has(c.id))}
              seleccion={seleccion}
              onChange={setSeleccion}
              vacio="Todos los estudiantes ya están en el programa."
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setMatriculando(false)}
                className="rounded-full border border-[var(--ac-borde)] px-4 py-2 text-sm text-white"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={seleccion.length === 0 || guardando}
                onClick={() => void matricular()}
                className="inline-flex items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 py-2 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
              >
                {guardando && <Loader2 className="size-4 animate-spin" />}
                Matricular ({seleccion.length})
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
