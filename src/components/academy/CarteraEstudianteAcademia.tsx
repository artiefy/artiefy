'use client';

import { useState } from 'react';

import { FileText, Loader2, Plus, X } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import { useMarca } from '~/components/marca/MarcaProvider';
import { type CarteraEstudiante } from '~/server/academy/cartera';

import { enviar } from './seccion/comun';

// Cartera de un estudiante de la academia, como la de Builders en Artiefy:
// valor del programa y número de cuotas, tabla de cuotas (programada, fecha
// real, método, valor), conceptos especiales, valor pagado y deuda, registrar
// pago de una cuota y la "Factura pago de matrícula" para imprimir.

const ESPECIALES = ['PÓLIZA Y CARNET', 'UNIFORME', 'DERECHOS DE GRADO'];
const METODOS = ['Efectivo', 'Transferencia', 'Tarjeta', 'Nequi', 'Daviplata'];

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const fechaCol = (f: string | null) =>
  f ? new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO') : '-';
const hoy = () => new Date().toISOString().slice(0, 10);

/** Fecha programada de la cuota n (mensual desde la fecha de inicio). */
const programada = (inicio: string | null, n: number) => {
  if (!inicio || !/^\d{4}-\d{2}-\d{2}/.test(inicio)) return null;
  const d = new Date(`${inicio.slice(0, 10)}T12:00:00`);
  d.setMonth(d.getMonth() + n - 1);
  return d.toISOString().slice(0, 10);
};

export function CarteraEstudianteAcademia({
  slug,
  userId,
  onClose,
  onCambio,
}: {
  slug: string;
  userId: string;
  onClose: () => void;
  onCambio: () => void;
}) {
  const marca = useMarca();
  const api = `/api/academia/${slug}/estudiantes/cartera?userId=${encodeURIComponent(userId)}`;
  const { data, mutate } = useSWR(api, async (url: string) => {
    const res = await fetch(url);
    const j = (await res.json().catch(() => ({}))) as CarteraEstudiante & {
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar la cartera');
    return j;
  });
  const [pagando, setPagando] = useState<string | null>(null);
  const [form, setForm] = useState({ monto: '', fecha: hoy(), metodo: '' });
  const [guardando, setGuardando] = useState(false);
  const [factura, setFactura] = useState(false);

  if (!data) {
    return (
      <Marco onClose={onClose} titulo="Cartera">
        <Loader2 className="m-8 size-6 animate-spin text-white/50" />
      </Marco>
    );
  }

  const { estudiante, valorPrograma, numeroCuotas, pagos } = data;
  const valorCuota = numeroCuotas > 0 ? valorPrograma / numeroCuotas : 0;
  const pagoDe = (concepto: string) =>
    pagos.find((p) => p.concepto.toUpperCase() === concepto.toUpperCase());
  const cuotas = Array.from({ length: numeroCuotas }, (_, i) => {
    const concepto = `Cuota ${i + 1}`;
    return {
      concepto,
      nro: i + 1,
      programada: programada(estudiante.fechaInicio, i + 1),
      pago: pagoDe(concepto),
    };
  });
  const especiales = ESPECIALES.map((concepto, i) => ({
    concepto,
    nro: numeroCuotas + i + 1,
    programada: null as string | null,
    pago: pagoDe(concepto),
  }));
  const pagadoCuotas = cuotas.reduce(
    (t, c) => t + (c.pago?.estado === 'pagado' ? c.pago.monto : 0),
    0
  );
  const pagadoTotal = pagos
    .filter((p) => p.estado === 'pagado')
    .reduce((t, p) => t + p.monto, 0);
  const deuda = Math.max(valorPrograma - pagadoCuotas, 0);
  const hoyIso = hoy();
  const enMora = cuotas.some(
    (c) => !c.pago && c.programada != null && c.programada < hoyIso
  );

  const guardarDato = async (campo: string, valor: string) => {
    try {
      await enviar(`/api/academia/${slug}/estudiantes`, 'PATCH', {
        userIds: [userId],
        campo,
        valor,
      });
      await mutate();
      onCambio();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const registrar = async () => {
    if (!pagando) return;
    setGuardando(true);
    try {
      await enviar(`/api/academia/${slug}/finanzas`, 'POST', {
        userId,
        concepto: pagando,
        monto: Number(form.monto),
        fecha: form.fecha,
        metodo: form.metodo,
        estado: 'pagado',
      });
      toast.success(`Pago de ${pagando} registrado`);
      setPagando(null);
      await mutate();
      onCambio();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const filas = [...cuotas, ...especiales];

  return (
    <Marco onClose={onClose} titulo={`Cartera · ${estudiante.nombre}`}>
      <div className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-white/60">
            Valor del programa
            <input
              type="number"
              min={0}
              defaultValue={valorPrograma || ''}
              onBlur={(e) =>
                Number(e.target.value) !== valorPrograma &&
                void guardarDato('valor_programa', e.target.value)
              }
              className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
            />
          </label>
          <label className="text-xs text-white/60">
            N° de cuotas
            <input
              type="number"
              min={1}
              max={36}
              defaultValue={numeroCuotas}
              onBlur={(e) =>
                Number(e.target.value) !== numeroCuotas &&
                void guardarDato('numero_cuotas', e.target.value)
              }
              className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
            />
          </label>
          <div className="text-xs text-white/60">
            Estado de cartera
            <div className="mt-1 flex items-center gap-2">
              <span
                className={`rounded-full px-3 py-1.5 text-xs font-semibold ${
                  enMora
                    ? 'bg-red-500/15 text-red-500'
                    : 'bg-emerald-500/15 text-emerald-500'
                }`}
              >
                {enMora ? 'En cartera' : 'Al día'}
              </span>
              {(estudiante.cartera ?? '') !==
                (enMora ? 'En cartera' : 'Al día') && (
                <button
                  type="button"
                  onClick={() =>
                    void guardarDato(
                      'cartera',
                      enMora ? 'En cartera' : 'Al día'
                    )
                  }
                  className="text-xs font-semibold text-[var(--ac-primario)] hover:underline"
                >
                  Aplicar a la lista
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full text-xs">
            <thead className="bg-[var(--ac-superficie)] text-left text-white/60 uppercase">
              <tr>
                <th className="px-3 py-2">Producto</th>
                <th className="px-3 py-2 text-center">N° pago</th>
                <th className="px-3 py-2">Fecha programada</th>
                <th className="px-3 py-2">Fecha real de pago</th>
                <th className="px-3 py-2">Método</th>
                <th className="px-3 py-2 text-right">Valor</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {filas.map((f) => {
                const vencida =
                  !f.pago && f.programada != null && f.programada < hoyIso;
                return (
                  <tr key={f.concepto} className="border-t border-white/5">
                    <td
                      className={`px-3 py-2 ${f.nro > numeroCuotas ? 'font-semibold' : ''} text-white`}
                    >
                      {f.concepto}
                    </td>
                    <td className="px-3 py-2 text-center text-white/70">
                      {f.nro}
                    </td>
                    <td
                      className={`px-3 py-2 ${vencida ? 'font-semibold text-red-400' : 'text-white/70'}`}
                    >
                      {fechaCol(f.programada)}
                    </td>
                    <td className="px-3 py-2 text-white/70">
                      {fechaCol(f.pago?.fecha ?? null)}
                    </td>
                    <td className="px-3 py-2 text-white/70">
                      {f.pago?.metodo ?? '-'}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-white">
                      {f.pago ? cop(f.pago.monto) : '-'}
                    </td>
                    <td className="px-3 py-2 text-right">
                      {!f.pago && (
                        <button
                          type="button"
                          onClick={() => {
                            setPagando(f.concepto);
                            setForm({
                              monto:
                                f.nro <= numeroCuotas && valorCuota
                                  ? String(Math.round(valorCuota))
                                  : '',
                              fecha: hoy(),
                              metodo: '',
                            });
                          }}
                          className="inline-flex items-center gap-1 rounded-full bg-[var(--ac-primario)]/15 px-2.5 py-1 font-semibold text-[var(--ac-primario)] hover:bg-[var(--ac-primario)]/25"
                        >
                          <Plus className="size-3" /> Pagar
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {pagando && (
          <div className="flex flex-wrap items-end gap-2 rounded-xl border border-[var(--ac-primario)]/30 bg-[var(--ac-primario)]/5 p-3">
            <span className="w-full text-sm font-semibold text-white">
              Registrar pago: {pagando}
            </span>
            <input
              type="number"
              min={0}
              placeholder="Valor"
              value={form.monto}
              onChange={(e) => setForm({ ...form, monto: e.target.value })}
              className="h-9 w-32 rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-2 text-sm text-white"
            />
            <input
              type="date"
              value={form.fecha}
              onChange={(e) => setForm({ ...form, fecha: e.target.value })}
              className="h-9 rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-2 text-sm text-white [color-scheme:inherit]"
            />
            <select
              value={form.metodo}
              onChange={(e) => setForm({ ...form, metodo: e.target.value })}
              className="h-9 rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-2 text-sm text-white"
            >
              <option value="">Método</option>
              {METODOS.map((m) => (
                <option key={m}>{m}</option>
              ))}
            </select>
            <button
              type="button"
              disabled={!form.monto || guardando}
              onClick={() => void registrar()}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-40"
            >
              {guardando && <Loader2 className="size-4 animate-spin" />}
              Guardar
            </button>
            <button
              type="button"
              onClick={() => setPagando(null)}
              className="h-9 px-2 text-sm text-white/60"
            >
              Cancelar
            </button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Total etiqueta="Valor del programa" valor={cop(valorPrograma)} />
          <Total
            etiqueta="Valor pagado (cuotas)"
            valor={cop(pagadoCuotas)}
            clase="text-emerald-400"
          />
          <Total
            etiqueta="Deuda restante"
            valor={cop(deuda)}
            clase="text-red-400"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setFactura(true)}
            className="inline-flex items-center gap-2 rounded-full bg-[var(--ac-primario)] px-4 py-2 text-sm font-semibold text-[var(--ac-primario-texto)]"
          >
            <FileText className="size-4" /> Factura pago
          </button>
        </div>
      </div>

      {factura && (
        <div className="fixed inset-0 z-[60] overflow-y-auto bg-black/70 p-4">
          <style>{`@media print {
            body * { visibility: hidden !important; }
            .factura-academia, .factura-academia * { visibility: visible !important; }
            .factura-academia { position: absolute; inset: 0; margin: 0; box-shadow: none; }
          }`}</style>
          <div className="factura-academia mx-auto max-w-3xl bg-[#FFFFFF] p-8 text-[#000000] shadow-2xl">
            <div className="flex items-start justify-between border-b-2 border-[#000000] pb-3">
              {marca.logoUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={marca.logoUrl}
                  alt={marca.nombre}
                  className="h-14 max-w-[180px] object-contain"
                />
              ) : (
                <span className="text-xl font-black">{marca.nombre}</span>
              )}
              <div className="text-right">
                <p className="text-xs font-semibold uppercase">
                  {marca.nombre}
                </p>
                <h2 className="text-lg font-bold">FACTURA PAGO DE MATRÍCULA</h2>
              </div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-x-6 gap-y-1 text-sm">
              <p>
                <strong>NOMBRE:</strong> {estudiante.nombre}
              </p>
              <p>
                <strong>CC:</strong> {estudiante.documento ?? '-'}
              </p>
              <p>
                <strong>CELULAR:</strong> {estudiante.telefono ?? '-'}
              </p>
              <p>
                <strong>EMAIL:</strong> {estudiante.email}
              </p>
              <p>
                <strong>PROGRAMA:</strong> {estudiante.programa ?? '-'}
              </p>
              <p>
                <strong>FECHA:</strong> {new Date().toLocaleDateString('es-CO')}
              </p>
              <p>
                <strong>DIRECCIÓN:</strong> {estudiante.direccion ?? '-'}
              </p>
              <p>
                <strong>CIUDAD:</strong> {estudiante.ciudad ?? '-'}
              </p>
              <p>
                <strong>ESTADO:</strong> {enMora ? 'En cartera' : 'Al día'}
              </p>
            </div>
            <table className="mt-4 w-full border-collapse text-xs">
              <thead>
                <tr>
                  {[
                    'PRODUCTO',
                    'N° PAGO',
                    'FECHA PROGRAMADA',
                    'FECHA REAL DE PAGO',
                    'MÉTODO DE PAGO',
                    'VALOR',
                  ].map((h) => (
                    <th
                      key={h}
                      className="border border-[#000000] px-2 py-1 text-left"
                    >
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.concepto}>
                    <td className="border border-[#000000] px-2 py-1">
                      {f.concepto}
                    </td>
                    <td className="border border-[#000000] px-2 py-1 text-center">
                      {f.nro}
                    </td>
                    <td className="border border-[#000000] px-2 py-1">
                      {fechaCol(f.programada)}
                    </td>
                    <td className="border border-[#000000] px-2 py-1">
                      {fechaCol(f.pago?.fecha ?? null)}
                    </td>
                    <td className="border border-[#000000] px-2 py-1">
                      {f.pago?.metodo ?? '-'}
                    </td>
                    <td className="border border-[#000000] px-2 py-1 text-right">
                      {cop(f.pago?.monto ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-4 grid grid-cols-2 gap-2 border-t-2 border-[#000000] pt-3 text-sm">
              <p>
                <strong>PLAN / VALOR PROGRAMA:</strong> {cop(valorPrograma)}
              </p>
              <p>
                <strong>VALOR PAGADO:</strong> {cop(pagadoTotal)}
              </p>
              <p className="text-base">
                <strong>DEUDA RESTANTE:</strong> {cop(deuda)}
              </p>
            </div>
            <p className="mt-6 text-center text-[10px] text-[#555555]">
              Este documento es un comprobante de los pagos registrados · Fecha
              de impresión: {new Date().toLocaleString('es-CO')}
            </p>
            <div className="mt-6 flex justify-center gap-2 print:hidden">
              <button
                type="button"
                onClick={() => window.print()}
                className="rounded bg-[#0B1726] px-4 py-2 text-sm font-semibold text-[#FFFFFF]"
              >
                Imprimir / Guardar PDF
              </button>
              <button
                type="button"
                onClick={() => setFactura(false)}
                className="rounded border border-[#0B1726] px-4 py-2 text-sm"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </Marco>
  );
}

function Total({
  etiqueta,
  valor,
  clase = 'text-white',
}: {
  etiqueta: string;
  valor: string;
  clase?: string;
}) {
  return (
    <div className="rounded-xl border border-white/10 bg-[var(--ac-superficie)] p-3">
      <p className="text-xs text-white/50 uppercase">{etiqueta}</p>
      <p className={`text-lg font-bold ${clase}`}>{valor}</p>
    </div>
  );
}

function Marco({
  titulo,
  onClose,
  children,
}: {
  titulo: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-[var(--ac-borde)] bg-[var(--ac-superficie)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[var(--ac-borde)] px-5 py-4">
          <h2 className="text-lg font-bold text-white">{titulo}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="text-white/50 hover:text-white"
          >
            <X className="size-5" />
          </button>
        </div>
        <div className="overflow-y-auto">{children}</div>
      </div>
    </div>
  );
}
