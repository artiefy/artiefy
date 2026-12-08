'use client';

import { useState } from 'react';

import { Loader2, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  ACCIONES,
  PERMISO_LIMITAR,
  PERMISOS_ACADEMIA,
} from '~/lib/academy/permisos';

import {
  ConfirmarEliminar,
  enviar,
  EstadoCarga,
  estilos,
  Modal,
  useDatosAcademia,
} from './comun';
import { SelectorCuentas } from './GruposAcademia';

// Usuarios y Roles › Roles Secundarios: roles con permisos sobre secciones
// del panel, asignados a cuentas de la academia.

interface Rol {
  id: number;
  nombre: string;
  permisos: string[];
  usuarios: { academyUserId: number; name: string | null; email: string }[];
}

// Roles base con permisos por defecto (2.1).
const ROLES_BASE = [
  {
    nombre: 'Administrativo',
    permisos: [
      'limitar',
      'estudiantes',
      'grupos',
      'formulario',
      'cursos',
      'programas',
      'proyectos',
      'tickets',
    ],
  },
  { nombre: 'Finanzas', permisos: ['limitar', 'finanzas', 'estudiantes:ver'] },
];

const ETIQUETA = Object.fromEntries(PERMISOS_ACADEMIA) as Record<
  string,
  string
>;

const ACCION = Object.fromEntries(ACCIONES) as Record<string, string>;

// "finanzas:ver" → "Finanzas · Ver"; "limitar" → "Limita el acceso".
const etiquetaPermiso = (p: string) => {
  if (p === PERMISO_LIMITAR) return 'Limita el acceso';
  const [s, a] = p.split(':');
  return a ? `${ETIQUETA[s!] ?? s} · ${ACCION[a] ?? a}` : (ETIQUETA[p] ?? p);
};

export function RolesSecundariosAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/roles-secundarios`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    roles: Rol[];
  }>(api);
  const { data: usuariosData } = useDatosAcademia<{
    usuarios: { id: number; name: string | null; email: string }[];
  }>(`/api/academia/${slug}/usuarios`);
  const cuentas = (usuariosData?.usuarios ?? []).map((u) => ({
    id: String(u.id),
    name: u.name ?? u.email,
    email: u.email,
  }));
  const [editando, setEditando] = useState<Rol | null>();
  const [borrando, setBorrando] = useState<Rol | null>(null);

  if (!data) {
    return (
      <EstadoCarga
        cargando={isLoading}
        error={error}
        sqlPendiente={sqlPendiente}
        script="academy_roles_secundarios.sql"
      />
    );
  }

  // Crea los roles base que falten, sin cuentas asignadas.
  const crearRolesBase = async () => {
    try {
      for (const b of ROLES_BASE) {
        if (data.roles.some((r) => r.nombre === b.nombre)) continue;
        await enviar(api, 'POST', {
          nombre: b.nombre,
          permisos: b.permisos,
          academyUserIds: [],
        });
      }
      toast.success('Roles base creados: asígnales las cuentas');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        {/* 2.1: Administrativo y Finanzas como roles que limitan el acceso
            (los demás roles base son Super-admin, Educador, Estudiante y
            Acudiente, y el super-admin de Artiefy). */}
        {ROLES_BASE.some(
          (b) => !data.roles.some((r) => r.nombre === b.nombre)
        ) && (
          <button
            type="button"
            onClick={() => void crearRolesBase()}
            className={estilos.botonSec}
          >
            Crear roles base (Administrativo y Finanzas)
          </button>
        )}
        <button
          type="button"
          onClick={() => setEditando(null)}
          className={estilos.boton}
        >
          <Plus className="size-4" /> Crear rol
        </button>
      </div>

      {data.roles.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-[var(--ac-borde)] p-10 text-center text-white/50">
          Todavía no hay roles secundarios.
        </p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.roles.map((r) => (
            <article
              key={r.id}
              className={`${estilos.tarjeta} flex flex-col gap-3`}
            >
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--ac-primario)]/15 text-[var(--ac-primario)]">
                  <ShieldCheck className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-white">{r.nombre}</h3>
                  <p className="text-xs text-white/60">
                    {r.usuarios.length}{' '}
                    {r.usuarios.length === 1 ? 'cuenta' : 'cuentas'}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1">
                {r.permisos.length === 0 ? (
                  <span className="text-xs text-white/40">Sin permisos</span>
                ) : (
                  r.permisos.map((p) => (
                    <span
                      key={p}
                      className={`${estilos.chip} border-[var(--ac-primario)]/30 bg-[var(--ac-primario)]/10 text-[var(--ac-primario)]`}
                    >
                      {etiquetaPermiso(p)}
                    </span>
                  ))
                )}
              </div>
              <div className="mt-auto flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditando(r)}
                  className={`${estilos.botonSec} h-9 flex-1`}
                >
                  <Pencil className="size-4" /> Editar
                </button>
                <button
                  type="button"
                  onClick={() => setBorrando(r)}
                  aria-label={`Eliminar ${r.nombre}`}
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
        <FormularioRol
          api={api}
          rol={editando}
          cuentas={cuentas}
          onClose={() => setEditando(undefined)}
          onSaved={async () => {
            setEditando(undefined);
            await mutate();
          }}
        />
      )}
      {borrando && (
        <ConfirmarEliminar
          titulo="Eliminar rol"
          texto={
            <>
              ¿Eliminar el rol{' '}
              <span className="font-semibold text-white">
                “{borrando.nombre}”
              </span>
              ? Se quita de las cuentas que lo tienen.
            </>
          }
          onClose={() => setBorrando(null)}
          onConfirmar={async () => {
            try {
              await enviar(`${api}/${borrando.id}`, 'DELETE');
              toast.success('Rol eliminado');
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

function FormularioRol({
  api,
  rol,
  cuentas,
  onClose,
  onSaved,
}: {
  api: string;
  rol: Rol | null;
  cuentas: { id: string; name: string; email: string }[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [nombre, setNombre] = useState(rol?.nombre ?? '');
  const [permisos, setPermisos] = useState<string[]>(rol?.permisos ?? []);
  const [asignados, setAsignados] = useState<string[]>(
    rol?.usuarios.map((u) => String(u.academyUserId)) ?? []
  );
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      await enviar(rol ? `${api}/${rol.id}` : api, rol ? 'PATCH' : 'POST', {
        nombre,
        permisos,
        academyUserIds: asignados.map(Number),
      });
      toast.success(rol ? 'Rol actualizado' : 'Rol creado');
      await onSaved();
    } catch (error) {
      toast.error((error as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo={rol ? 'Editar rol' : 'Crear rol'} onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className={estilos.etiqueta}>Nombre</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Coordinador, Cartera…"
            className={estilos.campo}
          />
        </label>
        <div>
          <span className={estilos.etiqueta}>Permisos</span>
          {/* 2.2: sin "Limitar", el rol es solo una etiqueta. */}
          <label className="mb-2 flex cursor-pointer items-start gap-2 rounded-lg border border-[var(--ac-borde)] px-3 py-2 text-sm text-white">
            <input
              type="checkbox"
              checked={permisos.includes(PERMISO_LIMITAR)}
              onChange={(e) =>
                setPermisos((ps) =>
                  e.target.checked
                    ? [...ps, PERMISO_LIMITAR]
                    : ps.filter((p) => p !== PERMISO_LIMITAR)
                )
              }
              className="mt-0.5 accent-[var(--ac-primario)]"
            />
            <span>
              Limitar el acceso a lo marcado
              <span className="block text-xs text-white/50">
                Las cuentas con este rol solo ven y usan las secciones y
                acciones marcadas; lo demás responde «acceso denegado».
              </span>
            </span>
          </label>
          <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
            <table className="w-full text-xs">
              <thead className="text-white/60">
                <tr>
                  <th className="px-2 py-1.5 text-left">Sección</th>
                  <th className="px-1 py-1.5">Todo</th>
                  {ACCIONES.map(([a, t]) => (
                    <th key={a} className="px-1 py-1.5">
                      {t}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {PERMISOS_ACADEMIA.map(([clave, texto]) => (
                  <tr key={clave} className="border-t border-[var(--ac-borde)]">
                    <td className="px-2 py-1.5 text-sm text-white">{texto}</td>
                    {[clave, ...ACCIONES.map(([a]) => `${clave}:${a}`)].map(
                      (k) => (
                        <td key={k} className="px-1 py-1.5 text-center">
                          <input
                            type="checkbox"
                            aria-label={k}
                            checked={permisos.includes(k)}
                            onChange={(e) =>
                              setPermisos((ps) =>
                                e.target.checked
                                  ? [...ps, k]
                                  : ps.filter((p) => p !== k)
                              )
                            }
                            className="accent-[var(--ac-primario)]"
                          />
                        </td>
                      )
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <div>
          <span className={estilos.etiqueta}>Cuentas con este rol</span>
          <SelectorCuentas
            cuentas={cuentas}
            seleccion={asignados}
            onChange={setAsignados}
            vacio="La academia aún no tiene cuentas."
          />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={estilos.botonSec}>
            Cancelar
          </button>
          <button
            type="button"
            onClick={() => void guardar()}
            disabled={guardando || !nombre.trim()}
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
