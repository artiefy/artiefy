'use client';

import { useState } from 'react';

import { Loader2, Save, ShieldCheck } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFechaHora,
  fmtPesos,
  useDatosAcademia,
} from './comun';

// Pagos en línea con PayU de la academia: configuración (6.1) y, para
// Finanzas, transacciones y diferencias de conciliación (6.4).

interface Config {
  configurado: boolean;
  merchantId: string;
  accountId: string;
  modo: 'sandbox' | 'produccion';
  activo: boolean;
  modoEfectivo: 'sandbox' | 'produccion';
  disponible: boolean;
}

export function ConfigPayuAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/payu`;
  const { data, error, isLoading, sqlPendiente, mutate } =
    useDatosAcademia<Config>(api);
  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Pagos en línea (PayU)
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Conecta la cuenta PayU de la academia: el dinero llega directo a ella,
        no a Artiefy. La API key se guarda cifrada y nunca se vuelve a mostrar.
      </p>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_payu.sql"
          />
        ) : !data.disponible ? (
          <EstadoCarga
            cargando={false}
            sqlPendiente
            script="academy_payu.sql"
          />
        ) : (
          <FormularioPayu
            key={JSON.stringify(data)}
            api={api}
            config={data}
            onSaved={async (c) => {
              await mutate(c, { revalidate: false });
            }}
          />
        )}
      </div>
    </div>
  );
}

function FormularioPayu({
  api,
  config,
  onSaved,
}: {
  api: string;
  config: Config;
  onSaved: (c: Config) => Promise<void>;
}) {
  const [merchantId, setMerchantId] = useState(config.merchantId);
  const [accountId, setAccountId] = useState(config.accountId);
  const [apiKey, setApiKey] = useState('');
  const [modo, setModo] = useState(config.modo);
  const [activo, setActivo] = useState(
    config.configurado ? config.activo : true
  );
  const [guardando, setGuardando] = useState(false);

  const guardar = async () => {
    setGuardando(true);
    try {
      const c = (await enviar(api, 'PUT', {
        merchantId,
        accountId,
        apiKey,
        modo,
        activo,
      })) as unknown as Config;
      toast.success('PayU guardado');
      await onSaved(c);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className={`${estilos.tarjeta} space-y-3`}>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className={estilos.etiqueta}>Merchant ID</span>
            <input
              value={merchantId}
              onChange={(e) => setMerchantId(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Account ID</span>
            <input
              value={accountId}
              onChange={(e) => setAccountId(e.target.value)}
              className={estilos.campo}
            />
          </label>
          <label className="block sm:col-span-2">
            <span className={estilos.etiqueta}>API key</span>
            <input
              type="password"
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={
                config.configurado
                  ? 'Guardada (escribe una nueva solo para cambiarla)'
                  : 'API key de la cuenta PayU'
              }
              className={estilos.campo}
            />
          </label>
          <label className="block">
            <span className={estilos.etiqueta}>Modo</span>
            <select
              value={modo}
              onChange={(e) =>
                setModo(e.target.value as 'sandbox' | 'produccion')
              }
              className={estilos.campo}
            >
              <option value="sandbox" className="bg-[var(--ac-fondo)]">
                Pruebas (sandbox)
              </option>
              <option value="produccion" className="bg-[var(--ac-fondo)]">
                Producción (cobros reales)
              </option>
            </select>
          </label>
          <label className="flex items-center gap-2 self-end pb-2 text-sm text-white">
            <input
              type="checkbox"
              checked={activo}
              onChange={(e) => setActivo(e.target.checked)}
              className="accent-[var(--ac-primario)]"
            />
            Mostrar «Pagar ahora» a estudiantes y acudientes
          </label>
        </div>
        <p className="flex items-center gap-2 text-xs text-white/50">
          <ShieldCheck className="size-4" />
          {config.configurado
            ? `Cobrando en ${config.modoEfectivo === 'produccion' ? 'producción' : 'pruebas (sandbox)'}.`
            : 'Aún sin configurar.'}{' '}
          Fuera del sitio publicado siempre se usa sandbox.
        </p>
      </section>
      <div className="flex justify-end">
        <button
          type="button"
          onClick={() => void guardar()}
          disabled={guardando || !merchantId || !accountId}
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

interface Transaccion {
  id: number;
  referencia: string;
  concepto: string;
  monto: number;
  estado: 'pendiente' | 'aprobado' | 'rechazado' | 'reversado';
  metodo: string | null;
  createdAt: string;
}

const ESTADO = {
  pendiente: 'text-amber-300',
  aprobado: 'text-emerald-300',
  rechazado: 'text-red-300',
  reversado: 'text-white/50',
};

export function PagosEnLineaAcademia({ slug }: { slug: string }) {
  const { data, error, isLoading, sqlPendiente } = useDatosAcademia<{
    transacciones: Transaccion[];
    diferencias: string[];
  }>(`/api/academia/${slug}/finanzas/pagos-en-linea`);
  return (
    <div className="mx-auto max-w-5xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Pagos en línea
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Pagos con PayU de estudiantes y acudientes, con su estado. Abajo, las
        diferencias de conciliación entre PayU y los pagos registrados.
      </p>
      <div className="mt-6">
        {!data ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente}
            script="academy_payu.sql"
          />
        ) : (
          <div className="space-y-4">
            <div
              className={`rounded-xl border px-4 py-3 text-sm ${
                data.diferencias.length
                  ? 'border-red-500/30 bg-red-500/10 text-red-200'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
              }`}
            >
              {data.diferencias.length ? (
                <ul className="list-inside list-disc space-y-1">
                  {data.diferencias.map((d) => (
                    <li key={d}>{d}</li>
                  ))}
                </ul>
              ) : (
                'Conciliación al día: cada pago aprobado en PayU está registrado una sola vez.'
              )}
            </div>
            {data.transacciones.length === 0 ? (
              <p className="text-sm text-white/50">
                Todavía no hay pagos en línea.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
                <table className={estilos.tabla}>
                  <thead>
                    <tr>
                      <th className={estilos.th}>Fecha</th>
                      <th className={estilos.th}>Referencia</th>
                      <th className={estilos.th}>Concepto</th>
                      <th className={estilos.th}>Monto</th>
                      <th className={estilos.th}>Medio</th>
                      <th className={estilos.th}>Estado</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.transacciones.map((t) => (
                      <tr key={t.id} className="text-white">
                        <td className={estilos.td}>
                          {fmtFechaHora(t.createdAt)}
                        </td>
                        <td className={`${estilos.td} font-mono text-xs`}>
                          {t.referencia}
                        </td>
                        <td className={estilos.td}>{t.concepto}</td>
                        <td className={estilos.td}>{fmtPesos(t.monto)}</td>
                        <td className={estilos.td}>{t.metodo ?? '—'}</td>
                        <td className={`${estilos.td} ${ESTADO[t.estado]}`}>
                          {t.estado}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
