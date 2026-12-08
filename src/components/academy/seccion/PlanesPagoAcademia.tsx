'use client';

import { useState } from 'react';

import { Loader2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtPesos,
  Modal,
  useDatosAcademia,
} from './comun';

// Finanzas › Planes de pago (4.2): plantillas de contado o N cuotas, con
// cuota inicial, periodicidad, día de vencimiento y descuento de contado.
// Se aplican desde la cartera de cada estudiante.

interface Plan {
  id: number;
  nombre: string;
  tipo: 'contado' | 'cuotas';
  numeroCuotas: number;
  cuotaInicial: number;
  periodicidad: 'mensual' | 'quincenal';
  diaVencimiento: number | null;
  descuentoContado: number;
}

export const describirPlan = (p: Plan) =>
  p.tipo === 'contado'
    ? `Contado${p.descuentoContado ? ` · ${p.descuentoContado} % de descuento` : ''}`
    : [
        p.cuotaInicial ? `Inicial ${fmtPesos(p.cuotaInicial)} +` : null,
        `${p.cuotaInicial ? p.numeroCuotas - 1 : p.numeroCuotas} cuotas ${p.periodicidad === 'quincenal' ? 'quincenales' : 'mensuales'}`,
        p.diaVencimiento ? `· vencen el día ${p.diaVencimiento}` : null,
      ]
        .filter(Boolean)
        .join(' ');

export function PlanesPagoAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/planes`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    planes: Plan[];
  }>(api);
  const [editando, setEditando] = useState<Plan | null | undefined>();

  const borrar = async (p: Plan) => {
    try {
      await enviar(`${api}?id=${p.id}`, 'DELETE');
      toast.success('Plan eliminado');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
            Planes de pago
          </h1>
          <p className="mt-1 text-sm text-white/60">
            Plantillas para asignar el plan de un estudiante desde su cartera.
            La última cuota absorbe el redondeo: el total siempre es exacto.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditando(null)}
          className={estilos.boton}
        >
          <Plus className="size-4" /> Nuevo plan
        </button>
      </div>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_planes_pago.sql"
          />
        ) : data.planes.length === 0 ? (
          <p className="rounded-xl border border-dashed border-white/15 bg-white/[0.03] p-10 text-center text-white/50">
            Todavía no hay planes. Crea uno, por ejemplo «Inicial 200.000 + 5
            cuotas».
          </p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {data.planes.map((p) => (
              <div key={p.id} className={estilos.tarjeta}>
                <p className="font-semibold text-white">{p.nombre}</p>
                <p className="mt-1 text-sm text-white/60">{describirPlan(p)}</p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setEditando(p)}
                    className={`${estilos.botonSec} h-9`}
                  >
                    Editar
                  </button>
                  <button
                    type="button"
                    onClick={() => void borrar(p)}
                    aria-label={`Eliminar ${p.nombre}`}
                    className="inline-flex h-9 items-center rounded-full px-3 text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
      {editando !== undefined && (
        <Formulario
          api={api}
          plan={editando}
          onClose={() => setEditando(undefined)}
          onSaved={async () => {
            setEditando(undefined);
            await mutate();
          }}
        />
      )}
    </div>
  );
}

function Formulario({
  api,
  plan,
  onClose,
  onSaved,
}: {
  api: string;
  plan: Plan | null;
  onClose: () => void;
  onSaved: () => Promise<void>;
}) {
  const [nombre, setNombre] = useState(plan?.nombre ?? '');
  const [tipo, setTipo] = useState<'contado' | 'cuotas'>(
    plan?.tipo ?? 'cuotas'
  );
  const [cuotas, setCuotas] = useState(
    String(
      plan ? (plan.cuotaInicial ? plan.numeroCuotas - 1 : plan.numeroCuotas) : 5
    )
  );
  const [inicial, setInicial] = useState(
    plan?.cuotaInicial ? plan.cuotaInicial.toLocaleString('es-CO') : ''
  );
  const [periodicidad, setPeriodicidad] = useState(
    plan?.periodicidad ?? 'mensual'
  );
  const [dia, setDia] = useState(
    plan?.diaVencimiento ? String(plan.diaVencimiento) : ''
  );
  const [descuento, setDescuento] = useState(
    String(plan?.descuentoContado ?? 0)
  );
  const [guardando, setGuardando] = useState(false);

  const valorInicial = Number(inicial.replace(/\D/g, '')) || 0;
  const guardar = async () => {
    setGuardando(true);
    try {
      await enviar(api, 'POST', {
        id: plan?.id,
        nombre,
        tipo,
        // Con cuota inicial, la inicial es la Cuota 1 y luego las N.
        numeroCuotas: Number(cuotas) + (valorInicial ? 1 : 0),
        cuotaInicial: valorInicial,
        periodicidad,
        diaVencimiento: dia || null,
        descuentoContado: Number(descuento) || 0,
      });
      toast.success('Plan guardado');
      await onSaved();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <Modal titulo={plan ? 'Editar plan' : 'Nuevo plan'} onClose={onClose}>
      <div className="space-y-4">
        <label className="block">
          <span className={estilos.etiqueta}>Nombre</span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Inicial 200.000 + 5 cuotas"
            className={estilos.campo}
          />
        </label>
        <label className="block">
          <span className={estilos.etiqueta}>Tipo</span>
          <select
            value={tipo}
            onChange={(e) => setTipo(e.target.value as 'contado' | 'cuotas')}
            className={estilos.campo}
          >
            <option value="cuotas" className="bg-[var(--ac-fondo)]">
              En cuotas
            </option>
            <option value="contado" className="bg-[var(--ac-fondo)]">
              De contado
            </option>
          </select>
        </label>
        {tipo === 'cuotas' ? (
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className={estilos.etiqueta}>
                Cuota inicial ($, opcional)
              </span>
              <input
                inputMode="numeric"
                value={inicial}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, '');
                  setInicial(d ? Number(d).toLocaleString('es-CO') : '');
                }}
                className={estilos.campo}
              />
            </label>
            <label className="block">
              <span className={estilos.etiqueta}>
                {valorInicial
                  ? 'Cuotas después de la inicial'
                  : 'Número de cuotas'}
              </span>
              <input
                type="number"
                min={1}
                max={35}
                value={cuotas}
                onChange={(e) => setCuotas(e.target.value)}
                className={estilos.campo}
              />
            </label>
            <label className="block">
              <span className={estilos.etiqueta}>Periodicidad</span>
              <select
                value={periodicidad}
                onChange={(e) =>
                  setPeriodicidad(e.target.value as 'mensual' | 'quincenal')
                }
                className={estilos.campo}
              >
                <option value="mensual" className="bg-[var(--ac-fondo)]">
                  Mensual
                </option>
                <option value="quincenal" className="bg-[var(--ac-fondo)]">
                  Quincenal (cada 15 días)
                </option>
              </select>
            </label>
            {periodicidad === 'mensual' && (
              <label className="block">
                <span className={estilos.etiqueta}>
                  Día de vencimiento (1 a 28, opcional)
                </span>
                <input
                  type="number"
                  min={1}
                  max={28}
                  value={dia}
                  onChange={(e) => setDia(e.target.value)}
                  placeholder="El de la fecha de inicio"
                  className={estilos.campo}
                />
              </label>
            )}
          </div>
        ) : (
          <label className="block max-w-xs">
            <span className={estilos.etiqueta}>
              Descuento por pago de contado (%)
            </span>
            <input
              type="number"
              min={0}
              max={100}
              value={descuento}
              onChange={(e) => setDescuento(e.target.value)}
              className={estilos.campo}
            />
            <span className="mt-1 block text-xs text-white/50">
              Al aplicarlo queda pendiente de aprobación de Finanzas.
            </span>
          </label>
        )}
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
