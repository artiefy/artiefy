'use client';

import { useState } from 'react';

import { Download } from 'lucide-react';
import { toast } from 'sonner';

import {
  enviar,
  EstadoCarga,
  estilos,
  fmtFecha,
  fmtPesos,
  useDatosAcademia,
} from './comun';

// Cola de facturación electrónica (6.6): cada pago aprobado queda aquí con
// su base, IVA y tratamiento según el concepto de cobro. Finanzas exporta las
// pendientes para su proveedor y marca cada una como emitida o con error.

type Estado = 'pendiente' | 'emitida' | 'error';

interface Factura {
  id: number;
  pagoId: number;
  estudiante: string | null;
  email: string | null;
  concepto: string;
  tratamientoIva: 'excluido' | 'exento' | 'gravado';
  ivaPorcentaje: number;
  base: number;
  iva: number;
  total: number;
  estado: Estado;
  numero: string | null;
  error: string | null;
  fechaPago: string;
  createdAt: string;
}

const ETIQUETA: Record<Estado, string> = {
  pendiente: 'Pendiente',
  emitida: 'Emitida',
  error: 'Con error',
};
const COLOR: Record<Estado, string> = {
  pendiente: 'border-amber-400/40 text-amber-300',
  emitida: 'border-emerald-400/40 text-emerald-300',
  error: 'border-red-400/40 text-red-300',
};

const csv = (v: string | number | null) => {
  const s = String(v ?? '');
  return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

function exportar(facturas: Factura[]) {
  const filas = [
    [
      'Pago',
      'Fecha de pago',
      'Estudiante',
      'Correo',
      'Concepto',
      'Tratamiento IVA',
      '% IVA',
      'Base',
      'IVA',
      'Total',
    ],
    ...facturas.map((f) => [
      f.pagoId,
      f.fechaPago,
      f.estudiante,
      f.email,
      f.concepto,
      f.tratamientoIva,
      f.ivaPorcentaje,
      f.base,
      f.iva,
      f.total,
    ]),
  ];
  const texto = filas.map((fila) => fila.map(csv).join(';')).join('\n');
  const url = URL.createObjectURL(
    new Blob([`\uFEFF${texto}`], { type: 'text/csv;charset=utf-8' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = 'facturas-pendientes.csv';
  a.click();
  URL.revokeObjectURL(url);
}

export function FacturasAcademia({ slug }: { slug: string }) {
  const api = `/api/academia/${slug}/finanzas/facturas`;
  const { data, error, isLoading, sqlPendiente, mutate } = useDatosAcademia<{
    disponible: boolean;
    facturas: Factura[];
  }>(api);
  const [filtro, setFiltro] = useState<Estado | 'todas'>('pendiente');
  const [ocupada, setOcupada] = useState<number | null>(null);

  const cambiar = async (f: Factura, estado: Estado) => {
    let numero = '';
    let motivo = '';
    if (estado === 'emitida') {
      numero = window.prompt('Número de la factura emitida') ?? '';
      if (!numero.trim()) return;
    }
    if (estado === 'error') {
      motivo = window.prompt('Error que devolvió el proveedor') ?? '';
      if (!motivo.trim()) return;
    }
    setOcupada(f.id);
    try {
      await enviar(`${api}/${f.id}`, 'PATCH', {
        estado,
        numero,
        error: motivo,
      });
      toast.success('Factura actualizada');
      await mutate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupada(null);
    }
  };

  const facturas = data?.facturas ?? [];
  const visibles =
    filtro === 'todas' ? facturas : facturas.filter((f) => f.estado === filtro);
  const pendientes = facturas.filter((f) => f.estado === 'pendiente');
  const conError = facturas.filter((f) => f.estado === 'error').length;

  return (
    <div className="mx-auto max-w-6xl">
      <h1 className="text-2xl font-bold text-[var(--ac-primario)] sm:text-3xl">
        Facturación electrónica
      </h1>
      <p className="mt-1 text-sm text-white/60">
        Cada pago aprobado queda aquí para facturar, con la base y el IVA según
        su concepto de cobro (los servicios educativos van excluidos). Exporta
        las pendientes para tu proveedor de facturación y marca cada una como
        emitida o con error.
      </p>
      <div className="mt-6">
        {!data || !data.disponible ? (
          <EstadoCarga
            cargando={isLoading}
            error={error}
            sqlPendiente={sqlPendiente || data?.disponible === false}
            script="academy_facturas.sql"
          />
        ) : (
          <div className="space-y-4">
            {conError > 0 && (
              <div className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-200">
                {conError === 1
                  ? 'Hay 1 factura con error.'
                  : `Hay ${conError} facturas con error.`}{' '}
                Corrígelas en tu proveedor y márcalas como emitidas.
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2">
              {(['pendiente', 'error', 'emitida', 'todas'] as const).map(
                (e) => (
                  <button
                    key={e}
                    type="button"
                    onClick={() => setFiltro(e)}
                    className={filtro === e ? estilos.boton : estilos.botonSec}
                  >
                    {e === 'todas' ? 'Todas' : ETIQUETA[e]} (
                    {e === 'todas'
                      ? facturas.length
                      : facturas.filter((f) => f.estado === e).length}
                    )
                  </button>
                )
              )}
              <button
                type="button"
                disabled={pendientes.length === 0}
                onClick={() => exportar(pendientes)}
                className={`${estilos.botonSec} ml-auto`}
              >
                <Download className="size-4" />
                Exportar pendientes
              </button>
            </div>
            {visibles.length === 0 ? (
              <p className="text-sm text-white/50">
                No hay facturas en esta lista.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-xl border border-[var(--ac-borde)]">
                <table className={estilos.tabla}>
                  <thead>
                    <tr>
                      <th className={estilos.th}>Pago</th>
                      <th className={estilos.th}>Estudiante</th>
                      <th className={estilos.th}>Concepto</th>
                      <th className={estilos.th}>IVA</th>
                      <th className={estilos.th}>Base</th>
                      <th className={estilos.th}>Total</th>
                      <th className={estilos.th}>Estado</th>
                      <th className={estilos.th} />
                    </tr>
                  </thead>
                  <tbody>
                    {visibles.map((f) => (
                      <tr key={f.id} className="align-top text-white">
                        <td className={estilos.td}>{fmtFecha(f.fechaPago)}</td>
                        <td className={estilos.td}>
                          {f.estudiante ?? '—'}
                          <span className="block text-xs text-white/40">
                            {f.email}
                          </span>
                        </td>
                        <td className={estilos.td}>{f.concepto}</td>
                        <td className={estilos.td}>
                          {f.tratamientoIva === 'gravado'
                            ? `${f.ivaPorcentaje} % · ${fmtPesos(f.iva)}`
                            : f.tratamientoIva === 'exento'
                              ? 'Exento'
                              : 'Excluido'}
                        </td>
                        <td className={estilos.td}>{fmtPesos(f.base)}</td>
                        <td className={estilos.td}>{fmtPesos(f.total)}</td>
                        <td className={estilos.td}>
                          <span
                            className={`${estilos.chip} ${COLOR[f.estado]}`}
                          >
                            {ETIQUETA[f.estado]}
                          </span>
                          {f.numero && (
                            <span className="mt-1 block text-xs text-white/60">
                              N.º {f.numero}
                            </span>
                          )}
                          {f.error && (
                            <span className="mt-1 block max-w-56 text-xs text-red-300">
                              {f.error}
                            </span>
                          )}
                        </td>
                        <td className={`${estilos.td} whitespace-nowrap`}>
                          <div className="flex flex-col items-end gap-1 text-xs">
                            {f.estado !== 'emitida' && (
                              <button
                                type="button"
                                disabled={ocupada === f.id}
                                onClick={() => void cambiar(f, 'emitida')}
                                className="text-emerald-300 hover:underline disabled:opacity-40"
                              >
                                Marcar emitida
                              </button>
                            )}
                            {f.estado !== 'error' && (
                              <button
                                type="button"
                                disabled={ocupada === f.id}
                                onClick={() => void cambiar(f, 'error')}
                                className="text-red-300 hover:underline disabled:opacity-40"
                              >
                                Registrar error
                              </button>
                            )}
                            {f.estado !== 'pendiente' && (
                              <button
                                type="button"
                                disabled={ocupada === f.id}
                                onClick={() => void cambiar(f, 'pendiente')}
                                className="text-white/60 hover:underline disabled:opacity-40"
                              >
                                Volver a pendiente
                              </button>
                            )}
                          </div>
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
