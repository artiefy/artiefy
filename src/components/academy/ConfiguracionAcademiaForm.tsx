'use client';

import { useState } from 'react';

import { Loader2, Plus, Save, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import {
  type ConfiguracionAcademia,
  type Periodo,
} from '~/server/academy/configuracion';

import { enviar } from './seccion/comun';

// Configuración institucional de una academia (1.6): escala de notas, días
// de mora, periodos académicos, política de datos y textos legales,
// contacto y recordatorios automáticos de cobro.

const campo =
  'h-10 w-full rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-fondo)] px-3 text-sm text-white focus:border-[var(--ac-primario)] focus:outline-none';
const area =
  'min-h-32 w-full rounded-xl border border-[var(--ac-borde)] bg-[var(--ac-fondo)] px-3 py-2 text-sm text-white focus:border-[var(--ac-primario)] focus:outline-none';
const etiqueta = 'mb-1 block text-xs font-semibold text-white/70';
const tarjeta =
  'space-y-3 rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] p-5';

export function ConfiguracionAcademiaForm({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/configuracion`;
  const { data, mutate } = useSWR(api, async (u: string) => {
    const res = await fetch(u);
    const j = (await res.json()) as ConfiguracionAcademia & { error?: string };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar');
    return j;
  });
  const [form, setForm] = useState<ConfiguracionAcademia | null>(null);
  const [desde, setDesde] = useState<ConfiguracionAcademia | null>(null);
  const [guardando, setGuardando] = useState(false);

  if (data && data !== desde) {
    setDesde(data);
    setForm(data);
  }
  if (!form) {
    return <Loader2 className="m-10 size-6 animate-spin text-white/50" />;
  }

  const cambiar = <K extends keyof ConfiguracionAcademia>(
    k: K,
    v: ConfiguracionAcademia[K]
  ) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const cambiarPeriodo = (i: number, p: Partial<Periodo>) =>
    cambiar(
      'periodos',
      form.periodos.map((x, j) => (j === i ? { ...x, ...p } : x))
    );

  const guardar = async () => {
    setGuardando(true);
    try {
      const nueva = (await enviar(api, 'PUT', form)) as ConfiguracionAcademia;
      await mutate(nueva, { revalidate: false });
      toast.success('Configuración guardada');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-4 text-white">
      <div>
        <h1 className="text-2xl font-bold text-[var(--ac-primario)]">
          Configuración académica
        </h1>
        <p className="text-sm text-white/60">
          Cada cambio queda en el registro de actividad con quién lo hizo, el
          valor anterior y el nuevo.
          {form.updatedAt &&
            ` Último cambio: ${new Date(form.updatedAt).toLocaleString('es-CO')}${form.updatedBy ? ` por ${form.updatedBy}` : ''}.`}
        </p>
      </div>

      {!form.disponible && (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-sm text-amber-300">
          Falta ejecutar <code>scripts/academy_configuracion.sql</code>.
          Mientras tanto se usan estos valores por defecto y no se pueden
          guardar.
        </p>
      )}

      <section className={tarjeta}>
        <h2 className="font-semibold">Notas</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={etiqueta}>Nota máxima de la escala</span>
            <input
              type="number"
              step="0.1"
              value={form.notaMaxima}
              onChange={(e) => cambiar('notaMaxima', Number(e.target.value))}
              className={campo}
            />
          </label>
          <label>
            <span className={etiqueta}>Nota mínima aprobatoria</span>
            <input
              type="number"
              step="0.1"
              value={form.notaMinima}
              onChange={(e) => cambiar('notaMinima', Number(e.target.value))}
              className={campo}
            />
          </label>
        </div>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold">Asistencia</h2>
        <label className="block max-w-xs">
          <span className={etiqueta}>Asistencia mínima (%)</span>
          <input
            type="number"
            min={0}
            max={100}
            value={form.asistenciaMinima}
            onChange={(e) =>
              cambiar('asistenciaMinima', Number(e.target.value))
            }
            className={campo}
          />
        </label>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4"
            checked={form.alertasAsistencia}
            onChange={(e) => cambiar('alertasAsistencia', e.target.checked)}
          />
          <span>
            Avisar por correo cuando un estudiante baje de la asistencia mínima
            <span className="block text-xs text-white/50">
              Llega al contacto de la academia y al acudiente (si tiene), una
              vez por grupo. Las excusas no cuentan como inasistencia.
            </span>
          </span>
        </label>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold">Mora</h2>
        <p className="text-xs text-white/50">
          Días de atraso de la cuota vencida más antigua. Antes del primer
          umbral el estudiante está en gracia.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label>
            <span className={etiqueta}>Restringido desde el día</span>
            <input
              type="number"
              min={1}
              value={form.moraRestringidoDesde}
              onChange={(e) =>
                cambiar('moraRestringidoDesde', Number(e.target.value))
              }
              className={campo}
            />
          </label>
          <label>
            <span className={etiqueta}>Suspendido desde el día</span>
            <input
              type="number"
              min={2}
              value={form.moraSuspendidoDesde}
              onChange={(e) =>
                cambiar('moraSuspendidoDesde', Number(e.target.value))
              }
              className={campo}
            />
          </label>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input
            type="checkbox"
            className="mt-1 size-4"
            checked={form.recordatoriosActivos}
            onChange={(e) => cambiar('recordatoriosActivos', e.target.checked)}
          />
          <span>
            Enviar recordatorios automáticos de cobro por correo
            <span className="block text-xs text-white/50">
              3 días antes del vencimiento, el día del vencimiento y a los 1, 5
              y 25 días de mora. Quedan en el historial de cada estudiante.
            </span>
          </span>
        </label>
      </section>

      <section className={tarjeta}>
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Periodos académicos</h2>
          <button
            type="button"
            onClick={() =>
              cambiar('periodos', [
                ...form.periodos,
                { nombre: '', inicio: '', fin: '' },
              ])
            }
            className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--ac-primario)]"
          >
            <Plus className="size-4" /> Agregar
          </button>
        </div>
        {form.periodos.length === 0 && (
          <p className="text-sm text-white/50">Sin periodos.</p>
        )}
        {form.periodos.map((p, i) => (
          <div key={i} className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr_auto]">
            <input
              value={p.nombre}
              onChange={(e) => cambiarPeriodo(i, { nombre: e.target.value })}
              placeholder="2027-1"
              className={campo}
            />
            <input
              type="date"
              value={p.inicio}
              onChange={(e) => cambiarPeriodo(i, { inicio: e.target.value })}
              className={campo}
            />
            <input
              type="date"
              value={p.fin}
              onChange={(e) => cambiarPeriodo(i, { fin: e.target.value })}
              className={campo}
            />
            <button
              type="button"
              onClick={() =>
                cambiar(
                  'periodos',
                  form.periodos.filter((_, j) => j !== i)
                )
              }
              aria-label="Quitar periodo"
              className="rounded-lg p-2 text-red-400 hover:bg-red-500/10"
            >
              <Trash2 className="size-4" />
            </button>
          </div>
        ))}
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold">Datos personales y textos legales</h2>
        <label className="block">
          <span className={etiqueta}>
            Política de tratamiento de datos (versión {form.politicaVersion})
          </span>
          <textarea
            value={form.politicaDatos}
            onChange={(e) => cambiar('politicaDatos', e.target.value)}
            className={area}
          />
          <span className="mt-1 block text-xs text-white/50">
            Se publica en /politica-de-datos de la academia. Si cambias el
            texto, sube la versión y se registra una nueva aceptación.
          </span>
        </label>
        <label className="block">
          <span className={etiqueta}>Textos legales (pie de documentos)</span>
          <textarea
            value={form.textosLegales}
            onChange={(e) => cambiar('textosLegales', e.target.value)}
            className={area}
          />
        </label>
      </section>

      <section className={tarjeta}>
        <h2 className="font-semibold">Contacto</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          <input
            value={form.contactoEmail}
            onChange={(e) => cambiar('contactoEmail', e.target.value)}
            placeholder="Correo"
            className={campo}
          />
          <input
            value={form.contactoTelefono}
            onChange={(e) => cambiar('contactoTelefono', e.target.value)}
            placeholder="Teléfono"
            className={campo}
          />
          <input
            value={form.contactoDireccion}
            onChange={(e) => cambiar('contactoDireccion', e.target.value)}
            placeholder="Dirección"
            className={campo}
          />
        </div>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={guardando || !form.disponible}
          className="inline-flex h-10 items-center gap-2 rounded-full bg-[var(--ac-primario)] px-5 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
        >
          {guardando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Guardar configuración
        </button>
      </div>
    </div>
  );
}
