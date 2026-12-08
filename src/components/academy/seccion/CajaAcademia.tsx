'use client';

import { useState } from 'react';

import { Loader2, Lock } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFechaHora,
  fmtPesos,
  useDatosAcademia,
} from './comun';

// Finanzas › Caja y cierre diario (6.7): recaudo del día por medio de pago
// frente a los recibos emitidos, y cierre de caja. Un día cerrado solo se
// corrige con nota y permiso Finanzas.

interface Caja {
  fecha: string;
  total: number;
  porMetodo: Record<string, number>;
  pagos: number;
  recibos: number;
  recibosTotal: number;
  diferencia: number;
  cierre: {
    total: number;
    porMetodo: Record<string, number>;
    createdAt: string;
  } | null;
}

const hoy = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());

export function CajaAcademia({ slug }: { slug: string }) {
  const [fecha, setFecha] = useState(hoy());
  const api = `/api/academia/${slug}/finanzas/caja`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    caja: Caja;
    cierres: { fecha: string; total: number; pagos: number }[];
  }>(`${api}?fecha=${fecha}`);
  const [cerrando, setCerrando] = useState(false);

  const cerrar = async () => {
    setCerrando(true);
    try {
      await enviar(api, 'POST', { fecha });
      toast.success('Caja cerrada');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCerrando(false);
    }
  };

  const caja = data?.caja;
  return (
    <div className="mx-auto max-w-4xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Caja y cierre diario
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Recaudo del día por medio de pago. Al cerrar la caja, los pagos de ese
        día solo se corrigen con una nota y permiso Finanzas.
      </p>
      <label className="mt-4 inline-block text-xs text-white/60">
        Día
        <input
          type="date"
          value={fecha}
          onChange={(e) => setFecha(e.target.value)}
          className={`${estilos.campo} mt-1 w-48`}
        />
      </label>

      <div className="mt-4">
        {!data || !caja ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_recibos_caja.sql"
          />
        ) : (
          <div className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-3">
              <div className={estilos.tarjeta}>
                <p className="text-xs text-white/50 uppercase">Recaudo</p>
                <p className="text-2xl font-bold text-white">
                  {fmtPesos(caja.total)}
                </p>
                <p className="text-xs text-white/50">{caja.pagos} pago(s)</p>
              </div>
              <div className={estilos.tarjeta}>
                <p className="text-xs text-white/50 uppercase">
                  Recibos emitidos
                </p>
                <p className="text-2xl font-bold text-white">
                  {fmtPesos(caja.recibosTotal)}
                </p>
                <p className="text-xs text-white/50">
                  {caja.recibos} recibo(s)
                </p>
              </div>
              <div className={estilos.tarjeta}>
                <p className="text-xs text-white/50 uppercase">Diferencia</p>
                <p
                  className={`text-2xl font-bold ${
                    caja.diferencia === 0 ? 'text-emerald-400' : 'text-red-400'
                  }`}
                >
                  {fmtPesos(caja.diferencia)}
                </p>
                <p className="text-xs text-white/50">
                  {caja.diferencia === 0
                    ? 'Cuadra con los recibos'
                    : 'Revisa los pagos sin recibo'}
                </p>
              </div>
            </div>

            <div className={estilos.tarjeta}>
              <h2 className="mb-2 font-semibold text-white">
                Por medio de pago
              </h2>
              {Object.keys(caja.porMetodo).length === 0 ? (
                <p className="text-sm text-white/50">Sin pagos ese día.</p>
              ) : (
                <ul className="space-y-1 text-sm">
                  {Object.entries(caja.porMetodo).map(([m, v]) => (
                    <li key={m} className="flex justify-between text-white/80">
                      <span>{m}</span>
                      <strong>{fmtPesos(v)}</strong>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {caja.cierre ? (
              <p className="flex items-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-200">
                <Lock className="size-4" /> Caja cerrada el{' '}
                {fmtFechaHora(caja.cierre.createdAt)} por{' '}
                {fmtPesos(caja.cierre.total)}.
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void cerrar()}
                disabled={cerrando}
                className={estilos.boton}
              >
                {cerrando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Lock className="size-4" />
                )}
                Cerrar caja del día
              </button>
            )}

            {data.cierres.length > 0 && (
              <div className={estilos.tarjeta}>
                <h2 className="mb-2 font-semibold text-white">
                  Últimos cierres
                </h2>
                <ul className="space-y-1 text-sm text-white/70">
                  {data.cierres.map((c) => (
                    <li key={c.fecha} className="flex justify-between">
                      <button
                        type="button"
                        onClick={() => setFecha(c.fecha)}
                        className="hover:text-[var(--ac-primario)] hover:underline"
                      >
                        {c.fecha}
                      </button>
                      <span>
                        {fmtPesos(c.total)} · {c.pagos} pago(s)
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
