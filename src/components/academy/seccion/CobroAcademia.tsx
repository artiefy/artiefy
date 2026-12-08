'use client';

import { useState } from 'react';

import { Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';

import { enviar, EstadoCarga, estilos, useDatosAcademia } from './comun';

// Configuraciones › Cobros, mora y retiros: recargo por mora (4.7) con tope
// en la tasa de usura vigente y % de devolución por retiro (4.9).

type Tipo = 'ninguno' | 'fijo' | 'interes';

interface Datos {
  cobro: {
    recargoTipo: Tipo;
    recargoValor: number;
    interesMoraEa: number;
    devolucionPorcentaje: number;
    disponible: boolean;
  };
  usura: { vigenteDesde: string; tasaEa: number } | null;
}

const mesLargo = (f: string) =>
  new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
    month: 'long',
    year: 'numeric',
  });

export function CobroAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/cobro`;
  const { data, error, isLoading, sqlPendiente, mutate } =
    useDatosAcademia<Datos>(api);

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Cobros, mora y retiros
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Recargo por las cuotas vencidas y lo que se devuelve cuando un
        estudiante se retira.
      </p>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_cobro.sql"
          />
        ) : !data.cobro.disponible ? (
          <EstadoCarga
            cargando={false}
            sqlPendiente
            script="academy_cobro.sql"
          />
        ) : (
          <Formulario
            key={JSON.stringify(data.cobro)}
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
  const { cobro, usura } = datos;
  const [tipo, setTipo] = useState<Tipo>(cobro.recargoTipo);
  const [valor, setValor] = useState(
    cobro.recargoValor ? cobro.recargoValor.toLocaleString('es-CO') : ''
  );
  const [tasa, setTasa] = useState(
    cobro.interesMoraEa ? String(cobro.interesMoraEa) : ''
  );
  const [devolucion, setDevolucion] = useState(
    String(cobro.devolucionPorcentaje)
  );
  const [guardando, setGuardando] = useState(false);

  const tasaN = Number(tasa.replace(',', '.'));
  const superaUsura =
    tipo === 'interes' &&
    !!usura &&
    Number.isFinite(tasaN) &&
    tasaN > usura.tasaEa;

  const guardar = async () => {
    setGuardando(true);
    try {
      const r = (await enviar(api, 'PUT', {
        recargoTipo: tipo,
        recargoValor: Number(valor.replace(/\D/g, '')),
        interesMoraEa: tasaN,
        devolucionPorcentaje: Number(devolucion),
      })) as unknown as Datos;
      toast.success('Cobros guardados');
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
        <h2 className="font-semibold text-white">Recargo por mora</h2>
        <p className="mt-1 text-xs text-white/50">
          Se muestra al estudiante y en la cartera sobre cada cuota vencida.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Tipo</span>
            <select
              value={tipo}
              onChange={(e) => setTipo(e.target.value as Tipo)}
              className={estilos.campo}
            >
              <option value="ninguno" className="bg-[var(--ac-fondo)]">
                Sin recargo
              </option>
              <option value="fijo" className="bg-[var(--ac-fondo)]">
                Valor fijo por cuota vencida
              </option>
              <option value="interes" className="bg-[var(--ac-fondo)]">
                Interés de mora (E.A.)
              </option>
            </select>
          </label>
          {tipo === 'fijo' && (
            <label className="block">
              <span className={estilos.etiqueta}>Valor por cuota ($)</span>
              <input
                inputMode="numeric"
                value={valor}
                onChange={(e) => {
                  const d = e.target.value.replace(/\D/g, '');
                  setValor(d ? Number(d).toLocaleString('es-CO') : '');
                }}
                className={estilos.campo}
              />
            </label>
          )}
          {tipo === 'interes' && (
            <label className="block">
              <span className={estilos.etiqueta}>Tasa efectiva anual (%)</span>
              <input
                inputMode="decimal"
                value={tasa}
                onChange={(e) => setTasa(e.target.value)}
                placeholder={usura ? `Máximo ${usura.tasaEa}` : ''}
                className={`${estilos.campo} ${superaUsura ? 'border-red-500' : ''}`}
              />
            </label>
          )}
        </div>
        {tipo === 'interes' && (
          <p
            className={`mt-3 text-xs ${superaUsura ? 'text-red-300' : 'text-white/50'}`}
          >
            {usura
              ? `Tasa de usura vigente (${mesLargo(usura.vigenteDesde)}): ${usura.tasaEa} % E.A. ${superaUsura ? 'La tasa escrita la supera: no se puede guardar.' : 'El interés no puede superarla.'}`
              : 'Artiefy todavía no ha cargado la tasa de usura: por ahora no se puede usar interés de mora.'}
          </p>
        )}
      </section>

      <section className={estilos.tarjeta}>
        <h2 className="font-semibold text-white">Retiros y devoluciones</h2>
        <p className="mt-1 text-xs text-white/50">
          Al retirar a un estudiante, las cuotas posteriores al retiro se
          anulan. De lo que haya pagado por adelantado se devuelve este
          porcentaje.
        </p>
        <label className="mt-4 block max-w-xs">
          <span className={estilos.etiqueta}>% de devolución</span>
          <input
            type="number"
            min={0}
            max={100}
            value={devolucion}
            onChange={(e) => setDevolucion(e.target.value)}
            className={estilos.campo}
          />
        </label>
      </section>

      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={guardando || superaUsura || (tipo === 'interes' && !usura)}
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
