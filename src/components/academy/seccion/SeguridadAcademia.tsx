'use client';

import { useState } from 'react';

import { Loader2, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import { enviar, EstadoCarga, estilos, useDatosAcademia } from './comun';

// Configuraciones › Seguridad de acceso (2.7): segundo factor obligatorio
// para los administradores de la academia y cierre de sesión por
// inactividad.

interface Datos {
  seguridad: {
    exigirSegundoFactor: boolean;
    inactividadMinutos: number;
    disponible: boolean;
  };
  segundoFactor: boolean;
}

export function SeguridadAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/seguridad`;
  const { data, error, isLoading, sqlPendiente, mutate } =
    useDatosAcademia<Datos>(api);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Seguridad de acceso
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Segundo factor obligatorio y cierre de sesión por inactividad para los
        administradores de la academia.
      </p>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_seguridad_invitaciones.sql"
          />
        ) : !data.seguridad.disponible ? (
          <EstadoCarga
            cargando={false}
            sqlPendiente
            script="academy_seguridad_invitaciones.sql"
          />
        ) : (
          <Formulario
            key={JSON.stringify(data.seguridad)}
            api={api}
            datos={data}
            onSaved={async (d) => {
              await mutate(d, { revalidate: false });
            }}
          />
        )}
      </div>
    </div>
  );
}

function Formulario({
  api,
  datos,
  onSaved,
}: {
  api: string;
  datos: Datos;
  onSaved: (d: Datos) => Promise<void>;
}) {
  const [exigir, setExigir] = useState(datos.seguridad.exigirSegundoFactor);
  const [minutos, setMinutos] = useState(
    String(datos.seguridad.inactividadMinutos || 30)
  );
  const [cerrar, setCerrar] = useState(datos.seguridad.inactividadMinutos > 0);
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = (await enviar(api, 'PUT', {
        exigirSegundoFactor: exigir,
        inactividadMinutos: cerrar ? Number(minutos) : 0,
      })) as unknown as Datos;
      toast.success('Seguridad guardada');
      await onSaved(r);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-5">
      <section className={estilos.tarjeta}>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={exigir}
            onChange={(e) => setExigir(e.target.checked)}
            className="mt-1 size-4 accent-[var(--ac-primario)]"
          />
          <span>
            <span className="font-semibold text-white">
              Exigir segundo factor a los administradores
            </span>
            <span className="mt-1 block text-xs text-white/50">
              Quien no lo tenga activado no puede abrir el panel ni las
              secciones de gestión (incluida Finanzas) hasta activarlo desde
              «Administrar cuenta › Seguridad».
            </span>
          </span>
        </label>
        <p
          className={`mt-3 flex items-center gap-2 text-xs ${
            datos.segundoFactor ? 'text-emerald-300' : 'text-amber-300'
          }`}
        >
          <ShieldCheck className="size-4" />
          {datos.segundoFactor
            ? 'Tu cuenta ya tiene segundo factor.'
            : 'Tu cuenta aún no tiene segundo factor: actívalo antes de exigirlo.'}
        </p>
      </section>

      <section className={estilos.tarjeta}>
        <label className="flex items-start gap-3">
          <input
            type="checkbox"
            checked={cerrar}
            onChange={(e) => setCerrar(e.target.checked)}
            className="mt-1 size-4 accent-[var(--ac-primario)]"
          />
          <span className="font-semibold text-white">
            Cerrar la sesión de los administradores por inactividad
          </span>
        </label>
        {cerrar && (
          <label className="mt-3 block max-w-xs">
            <span className={estilos.etiqueta}>Minutos sin actividad</span>
            <input
              type="number"
              min={5}
              max={480}
              value={minutos}
              onChange={(e) => setMinutos(e.target.value)}
              className={estilos.campo}
            />
          </label>
        )}
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={guardando || (exigir && !datos.segundoFactor)}
          className={estilos.boton}
        >
          {guardando ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Guardar
        </button>
      </div>
    </div>
  );
}
