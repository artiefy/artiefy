'use client';

import { useState } from 'react';

import { CheckCircle2, FileText, Loader2, Save, Upload, X } from 'lucide-react';
import { toast } from 'sonner';
import useSWR from 'swr';

import { useMarca } from '~/components/marca/MarcaProvider';
import {
  calcularCartera,
  fechasProgramadas,
  recargoMora,
  type ReglaRecargo,
} from '~/lib/academy/cartera-calculo';
import { subirArchivo } from '~/lib/academy/subir-logo';
import { type CarteraEstudiante } from '~/server/academy/cartera';
import { type EstadoAceptacion } from '~/server/academy/plan-aceptacion';

import { enviar } from './seccion/comun';
import { MatriculaEnUnPaso } from './MatriculaEnUnPaso';

// Cartera de un estudiante de la academia, igual que la de Builders en
// Artiefy (programs/enrolled_users): valor del programa y número de cuotas,
// resumen (pagado, valor de cuota, restante y lo que toca pagar ahora), tabla
// de cuotas editable (fecha programada, fecha real, método y valor) con barra
// de "Cambios sin guardar", comprobante y verificación por cuota, y la
// "Factura pago de matrícula" para imprimir.

const ESPECIALES = ['PÓLIZA Y CARNET', 'UNIFORME', 'DERECHOS DE GRADO'];
const METODOS = [
  'Efectivo',
  'Transferencia',
  'Tarjeta',
  'Nequi',
  'Daviplata',
  'PSE',
];

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
// Fechas AAAA-MM-DD como fecha local (sin el desfase de un día por UTC).
const fechaCol = (f: string | null | undefined) =>
  f ? new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO') : '-';
const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
// Solo dígitos: "1.200.000" → 1200000 (es-CO usa punto de miles).
const soloDigitos = (v: string) => v.replace(/\D/g, '');
const conMiles = (digitos: string) =>
  digitos ? Number(digitos).toLocaleString('es-CO') : '';

/**
 * Suma meses a una fecha AAAA-MM-DD conservando el día (31 ene + 1 mes →
 * 28 o 29 feb), igual que la cartera de Artiefy.
 */
function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return '';
  const mes0 = m - 1 + meses;
  const anio = a + Math.floor(mes0 / 12);
  const mes = ((mes0 % 12) + 12) % 12;
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

interface FilaEditable {
  programada: string;
  fechaReal: string;
  metodo: string;
  valor: string; // solo dígitos
}

type Pago = CarteraEstudiante['pagos'][number];

const clave = (f: FilaEditable) =>
  `${f.programada}|${f.fechaReal}|${f.metodo}|${f.valor}`;

function filasDe(data: CarteraEstudiante) {
  const pagoDe = (concepto: string) =>
    data.pagos
      .filter((p) => p.concepto.toUpperCase() === concepto.toUpperCase())
      .at(-1);
  const conceptos = [
    ...Array.from(
      { length: data.numeroCuotas },
      (_, i) => [`Cuota ${i + 1}`, true] as const
    ),
    // Cuotas del acuerdo de pago aceptado (4.8): sus pagos se registran aquí.
    ...(data.acuerdo?.cuotas ?? []).map((c) => [c.concepto, false] as const),
    ...ESPECIALES.map((c) => [c, false] as const),
  ];
  // Fechas de las cuotas con el mismo cálculo del estado de cuenta: las
  // guardadas y, las que faltan, según el plan (periodicidad y día de
  // vencimiento, 4.2).
  const guardadas = conceptos.map(([c]) => data.programadas[c] ?? '');
  const fechasCuotas = fechasProgramadas({
    valorPrograma: 0,
    numeroCuotas: data.numeroCuotas,
    fechaInicio: data.estudiante.fechaInicio,
    programadas: data.programadas,
    pagos: [],
    plan: data.plan,
  });
  const fechaAcuerdo = (concepto: string) =>
    data.acuerdo?.cuotas.find((c) => c.concepto === concepto)?.fecha;
  const programadas = conceptos.map(([concepto, esCuota], i) =>
    esCuota
      ? (fechasCuotas[i] ?? '')
      : (fechaAcuerdo(concepto) ?? guardadas[i]!)
  );

  return conceptos.map(([concepto, esCuota], i) => {
    const pago = pagoDe(concepto);
    const editable: FilaEditable = {
      programada: programadas[i]!,
      fechaReal: pago?.fecha?.slice(0, 10) ?? '',
      metodo: pago?.metodo ?? '',
      valor: pago ? String(pago.monto) : '',
    };
    const acuerdo = data.acuerdo?.cuotas.find((c) => c.concepto === concepto);
    return {
      concepto,
      nro: acuerdo ? Number(concepto.replace(/\D/g, '')) : i + 1,
      esCuota,
      esAcuerdo: !!acuerdo,
      pago,
      editable,
    };
  });
}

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
      aceptacion?: EstadoAceptacion;
      recargo?: ReglaRecargo | null;
      devolucionPorcentaje?: number;
      recibos?: {
        id: number;
        consecutivo: number;
        concepto: string;
        monto: number;
        fecha: string;
      }[];
      error?: string;
    };
    if (!res.ok) throw new Error(j.error ?? 'No se pudo cargar la cartera');
    return j;
  });

  // Copia editable de las filas; se reinicia cada vez que llega la cartera
  // del servidor (al abrir y después de guardar).
  const [deDatos, setDeDatos] = useState<CarteraEstudiante | null>(null);
  const [edit, setEdit] = useState<Record<string, FilaEditable>>({});
  const [guardando, setGuardando] = useState(false);
  const [subiendo, setSubiendo] = useState<string | null>(null);
  const [factura, setFactura] = useState(false);
  const [matriculando, setMatriculando] = useState(false);

  if (data && data !== deDatos) {
    setDeDatos(data);
    setEdit(
      Object.fromEntries(filasDe(data).map((f) => [f.concepto, f.editable]))
    );
  }

  if (!data) {
    return (
      <Marco onClose={onClose} titulo="Cartera">
        <Loader2 className="m-8 size-6 animate-spin text-white/50" />
      </Marco>
    );
  }

  const { estudiante, valorPrograma, numeroCuotas, pagos } = data;
  const base = filasDe(data);
  const filaEdit = (concepto: string) =>
    edit[concepto] ?? base.find((f) => f.concepto === concepto)!.editable;
  const sinGuardar = base.filter(
    (f) => clave(filaEdit(f.concepto)) !== clave(f.editable)
  );

  const hoyIso = hoy();
  // Resumen con el mismo cálculo del estado de cuenta del estudiante y del
  // reporte de cartera (abonos aplicados a la cuota más antigua).
  // Las cuotas se calculan sobre el valor menos descuentos aprobados (4.4).
  const valorNeto = data.valorNeto ?? valorPrograma;
  const resumen = calcularCartera(
    {
      valorPrograma: valorNeto,
      numeroCuotas,
      fechaInicio: estudiante.fechaInicio,
      programadas: Object.fromEntries(
        base
          .filter((f) => f.esCuota && f.editable.programada)
          .map((f) => [f.concepto, f.editable.programada])
      ),
      pagos,
      fechaRetiro: data.retiro?.fecha,
      plan: data.plan,
      acuerdo: data.acuerdo,
    },
    hoyIso
  );
  // Recargo por mora (4.7) de las cuotas vencidas, aparte del valor.
  const recargo = recargoMora(resumen.cuotas, data.recargo);
  const valorCuota = resumen.valorCuota;
  const pagadoCuotas = resumen.pagado;
  const pagadoTotal = pagos
    .filter((p) => p.estado === 'pagado')
    .reduce((t, p) => t + p.monto, 0);
  const deuda = resumen.saldo;
  const proxima = resumen.proxima;
  const estadoDe = (f: (typeof base)[number]) =>
    resumen.cuotas.find((c) => c.concepto === f.concepto)?.estado;
  const vencida = (f: (typeof base)[number]) => estadoDe(f) === 'vencida';
  const enMora = resumen.vencido > 0;

  // Las filas como quedaron guardadas (para la factura).
  const filas = base.map((f) => ({
    concepto: f.concepto,
    nro: f.nro,
    programada: f.editable.programada || null,
    pago: f.pago,
  }));

  const cambiar = (concepto: string, cambio: Partial<FilaEditable>) =>
    setEdit((e) => ({
      ...e,
      [concepto]: { ...filaEdit(concepto), ...cambio },
    }));

  // Fecha programada de una cuota: las cuotas siguientes se recalculan en
  // cascada (una por mes, el mismo día), como en Artiefy.
  const cambiarProgramada = (concepto: string, fecha: string) => {
    const desde = base.findIndex((f) => f.concepto === concepto);
    setEdit((e) => {
      const next = {
        ...e,
        [concepto]: { ...filaEdit(concepto), programada: fecha },
      };
      if (fecha && base[desde]?.esCuota) {
        for (let k = desde + 1; k < base.length; k++) {
          const f = base[k]!;
          if (!f.esCuota) break;
          next[f.concepto] = {
            ...(e[f.concepto] ?? f.editable),
            programada: sumarMeses(fecha, k - desde),
          };
        }
      }
      return next;
    });
  };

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

  /** Guarda las filas indicadas; devuelve los ids de pago por concepto. */
  const guardarFilas = async (conceptos: string[]) => {
    const r = (await enviar(
      `/api/academia/${slug}/estudiantes/cartera`,
      'POST',
      {
        userId,
        cuotas: conceptos.map((concepto) => {
          const f = filaEdit(concepto);
          return {
            concepto,
            programada: f.programada || null,
            fechaReal: f.fechaReal || null,
            metodo: f.metodo || null,
            valor: f.valor ? Number(f.valor) : null,
          };
        }),
      }
    )) as { ids?: Record<string, number | null>; cartera?: CarteraEstudiante };
    // Con revalidación: cambiar fechas o valores cambia si falta aceptar el
    // plan (4.3), y eso no viene en la respuesta del POST.
    if (r.cartera) await mutate({ ...r.cartera, aceptacion: data?.aceptacion });
    onCambio();
    return r.ids ?? {};
  };

  const guardarCambios = async () => {
    if (sinGuardar.length === 0) return;
    setGuardando(true);
    try {
      await guardarFilas(sinGuardar.map((f) => f.concepto));
      toast.success('✅ Cambios guardados');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGuardando(false);
    }
  };

  const cerrar = () => {
    if (
      sinGuardar.length > 0 &&
      !confirm(
        `Hay cambios sin guardar en: ${sinGuardar.map((f) => f.concepto).join(', ')}.\n\n¿Cerrar sin guardar?`
      )
    ) {
      return;
    }
    onClose();
  };

  // Comprobante: la cuota debe tener su pago guardado (se guarda antes si
  // hace falta) y luego se sube el archivo y se asocia al pago.
  const subirComprobante = async (concepto: string, file: File | undefined) => {
    if (!file) return;
    const f = filaEdit(concepto);
    if (!f.valor || !f.fechaReal) {
      toast.error(
        `${concepto}: escribe el valor y la fecha real de pago antes de subir el comprobante.`
      );
      return;
    }
    setSubiendo(concepto);
    try {
      const fila = base.find((b) => b.concepto === concepto);
      let pagoId = fila?.pago?.id ?? null;
      if (!pagoId || clave(f) !== clave(fila!.editable)) {
        pagoId = (await guardarFilas([concepto]))[concepto] ?? null;
      }
      if (!pagoId) throw new Error('No se pudo guardar la cuota.');
      const key = await subirArchivo(file);
      await enviar(
        `/api/academia/${slug}/finanzas/${pagoId}/verificacion`,
        'PATCH',
        { comprobanteKey: key, comprobanteNombre: file.name }
      );
      await mutate();
      toast.success(`Comprobante de ${concepto} subido`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSubiendo(null);
    }
  };

  const verificar = async (pago: Pago, verificado: boolean) => {
    try {
      await enviar(
        `/api/academia/${slug}/finanzas/${pago.id}/verificacion`,
        'PATCH',
        { verificado }
      );
      await mutate();
      toast.success(verificado ? 'Pago verificado' : 'Verificación quitada');
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const celda =
    'h-8 w-full rounded-md border border-white/15 bg-[var(--ac-fondo)] px-2 text-xs text-white focus:border-[var(--ac-primario)] focus:outline-none';

  return (
    <Marco onClose={cerrar} titulo={`Cartera · ${estudiante.nombre}`}>
      <div className="space-y-4 p-5">
        <div className="grid gap-3 sm:grid-cols-3">
          <label className="text-xs text-white/60">
            Valor del programa
            <input
              type="text"
              inputMode="numeric"
              key={`vp-${valorPrograma}`}
              defaultValue={conMiles(String(valorPrograma || ''))}
              onChange={(e) => {
                e.target.value = conMiles(soloDigitos(e.target.value));
              }}
              onBlur={(e) => {
                const v = soloDigitos(e.target.value);
                if (Number(v || 0) !== valorPrograma) {
                  void guardarDato('valor_programa', v);
                }
              }}
              className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
            />
          </label>
          <label className="text-xs text-white/60">
            N° de cuotas
            <input
              type="number"
              min={1}
              max={36}
              key={`nc-${numeroCuotas}`}
              defaultValue={numeroCuotas}
              onBlur={(e) => {
                const n = Number(e.target.value);
                if (!Number.isInteger(n) || n < 1 || n > 36) {
                  toast.error('El número de cuotas va de 1 a 36.');
                  e.target.value = String(numeroCuotas);
                  return;
                }
                if (n !== numeroCuotas) {
                  void guardarDato('numero_cuotas', String(n));
                }
              }}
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

        {/* Matrícula en un paso (3.4) */}
        <button
          type="button"
          onClick={() => setMatriculando(true)}
          className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--ac-primario)]/40 px-4 text-sm font-semibold text-[var(--ac-primario)] hover:bg-[var(--ac-primario)]/10"
        >
          Matrícula en un paso (programa, grupo, plan y constancia)
        </button>
        {matriculando && (
          <MatriculaEnUnPaso
            slug={slug}
            userId={userId}
            nombre={estudiante.nombre}
            valorActual={valorPrograma}
            onClose={() => setMatriculando(false)}
            onListo={async () => {
              setMatriculando(false);
              await mutate();
              onCambio();
            }}
          />
        )}

        {/* Plan de pago (4.2): plantilla aplicada y sus reglas */}
        <AplicarPlan
          slug={slug}
          userId={userId}
          plan={data.plan}
          onCambio={async () => {
            await mutate();
            onCambio();
          }}
        />

        {/* Resumen, como en Artiefy */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Total
            etiqueta={
              resumen.retirado
                ? 'Hasta el retiro'
                : data.descuento
                  ? 'Programa con descuento'
                  : 'Programa'
            }
            valor={cop(resumen.valorTotal)}
          />
          <Total
            etiqueta="Pagado"
            valor={cop(pagadoCuotas)}
            clase="text-emerald-400"
          />
          <Total
            etiqueta="Valor cuota"
            valor={cop(valorCuota)}
            clase="text-cyan-400"
          />
          <Total etiqueta="Restante" valor={cop(deuda)} clase="text-red-400" />
        </div>
        <p className="rounded-xl border border-white/10 bg-[var(--ac-superficie)] px-4 py-2.5 text-sm text-white/80">
          {!valorPrograma ? (
            'Escribe el valor del programa para calcular las cuotas.'
          ) : proxima && deuda > 0 ? (
            <>
              <strong className="text-white">Por pagar ahora:</strong>{' '}
              {proxima.concepto} · {cop(proxima.saldo)}
              {proxima.programada && ` · vence ${fechaCol(proxima.programada)}`}
            </>
          ) : (
            <strong className="text-emerald-400">
              Programa pagado completo
            </strong>
          )}
        </p>

        {/* Recibos emitidos (6.5) */}
        {!!data.recibos?.length && (
          <div className="rounded-xl border border-white/10 bg-[var(--ac-superficie)] px-4 py-2.5 text-sm text-white/80">
            <span className="mr-2 font-semibold text-white">Recibos:</span>
            {data.recibos.map((r) => (
              <a
                key={r.id}
                href={`/api/academia/${slug}/recibos/${r.id}`}
                className="mr-3 inline-block text-[var(--ac-primario)] hover:underline"
              >
                N.º {r.consecutivo} ({r.concepto}, {cop(r.monto)})
              </a>
            ))}
          </div>
        )}

        {/* Recargo por mora (4.7) */}
        {recargo.total > 0 && (
          <p className="rounded-xl border border-red-500/30 bg-red-500/10 px-4 py-2.5 text-sm text-red-200">
            Recargo por mora de las cuotas vencidas:{' '}
            <strong>{cop(recargo.total)}</strong>
            {data.recargo?.tipo === 'interes'
              ? ` (${data.recargo.tasaEa} % E.A.)`
              : ` (${cop(data.recargo?.valor ?? 0)} por cuota vencida)`}
            .
          </p>
        )}

        {/* Acuerdo de pago (4.8) */}
        <AcuerdoPagoAdmin
          slug={slug}
          userId={userId}
          acuerdo={data.acuerdo}
          propuesto={data.acuerdoPropuesto}
          vencido={resumen.vencido}
          onCambio={async () => {
            await mutate();
            onCambio();
          }}
        />

        {/* Retiro (4.9) */}
        <RetiroEstudiante
          slug={slug}
          userId={userId}
          retiro={data.retiro}
          aFavor={resumen.aFavor}
          devolucionPorcentaje={data.devolucionPorcentaje ?? 0}
          onCambio={async () => {
            await mutate();
            onCambio();
          }}
        />

        {/* Descuentos y becas aprobados (4.4) */}
        {!!data.descuento && (
          <p className="rounded-xl border border-white/10 bg-[var(--ac-superficie)] px-4 py-2.5 text-sm text-white/80">
            Valor del programa {cop(valorPrograma)} · descuentos y becas
            aprobados{' '}
            <strong className="text-emerald-400">−{cop(data.descuento)}</strong>
            . Se gestionan en Finanzas › Descuentos y becas.
          </p>
        )}

        {/* Aceptación en línea del plan (4.3) */}
        {data.aceptacion && data.aceptacion.cronograma.length > 0 && (
          <div
            className={`flex flex-wrap items-center gap-3 rounded-xl border px-4 py-2.5 text-sm ${
              data.aceptacion.pendiente
                ? 'border-amber-500/30 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            <span className="flex-1">
              {data.aceptacion.pendiente
                ? data.aceptacion.cambio
                  ? 'El plan cambió después de aceptado: falta que lo acepte de nuevo.'
                  : 'El estudiante aún no ha aceptado el plan de pago.'
                : `Plan aceptado por ${data.aceptacion.ultima?.nombre ?? ''} (${data.aceptacion.ultima?.aceptadoPor ?? ''}) el ${new Date(
                    data.aceptacion.ultima?.createdAt ?? ''
                  ).toLocaleString('es-CO', {
                    dateStyle: 'medium',
                    timeStyle: 'short',
                  })}.`}
            </span>
            {data.aceptacion.ultima && (
              <a
                href={`/api/academia/${slug}/plan-aceptacion/pdf?userId=${encodeURIComponent(userId)}`}
                className="inline-flex items-center gap-1.5 font-semibold text-white hover:underline"
              >
                <FileText className="size-4" />
                {data.aceptacion.pendiente
                  ? 'PDF de la aceptación anterior'
                  : 'Descargar acuerdo (PDF)'}
              </a>
            )}
          </div>
        )}

        <div className="overflow-x-auto rounded-xl border border-white/10">
          <table className="w-full min-w-[860px] text-xs">
            <thead className="bg-[var(--ac-superficie)] text-left text-white/60 uppercase">
              <tr>
                <th className="px-3 py-2">Producto</th>
                <th className="p-2 text-center">N°</th>
                <th className="p-2">Fecha programada</th>
                <th className="p-2">Fecha real de pago</th>
                <th className="p-2">Método</th>
                <th className="p-2 text-right">Valor</th>
                <th className="p-2">Comprobante</th>
              </tr>
            </thead>
            <tbody>
              {base.map((f) => {
                const e = filaEdit(f.concepto);
                const cambiada = clave(e) !== clave(f.editable);
                const esVencida = vencida(f);
                return (
                  <tr
                    key={f.concepto}
                    className={`border-t border-white/5 ${cambiada ? 'bg-amber-500/10' : ''}`}
                  >
                    <td
                      className={`px-3 py-1.5 text-white ${f.esCuota ? '' : 'font-semibold'}`}
                    >
                      {f.concepto}
                      {estadoDe(f) === 'en_acuerdo' && (
                        <span className="ml-2 rounded-full bg-violet-500/15 px-2 py-0.5 text-[10px] font-semibold text-violet-300">
                          En acuerdo
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5 text-center text-white/70">
                      {f.nro}
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        value={e.programada}
                        // Las fechas del acuerdo son las aceptadas.
                        disabled={f.esAcuerdo}
                        onChange={(ev) =>
                          cambiarProgramada(f.concepto, ev.target.value)
                        }
                        className={`${celda} [color-scheme:inherit] ${esVencida ? 'border-red-500/60 text-red-400' : ''}`}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="date"
                        value={e.fechaReal}
                        onChange={(ev) =>
                          cambiar(f.concepto, { fechaReal: ev.target.value })
                        }
                        className={`${celda} [color-scheme:inherit]`}
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <select
                        value={e.metodo}
                        onChange={(ev) =>
                          cambiar(f.concepto, { metodo: ev.target.value })
                        }
                        className={celda}
                      >
                        <option value="">-</option>
                        {[
                          ...METODOS,
                          ...(e.metodo && !METODOS.includes(e.metodo)
                            ? [e.metodo]
                            : []),
                        ].map((m) => (
                          <option key={m}>{m}</option>
                        ))}
                      </select>
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="$ 0"
                        value={conMiles(e.valor)}
                        onChange={(ev) => {
                          const valor = soloDigitos(ev.target.value);
                          cambiar(f.concepto, {
                            valor,
                            // Al escribir un valor sin fecha real, hoy.
                            ...(valor && !e.fechaReal
                              ? { fechaReal: hoyIso }
                              : {}),
                          });
                        }}
                        className={`${celda} w-28 text-right font-semibold`}
                      />
                      {f.esCuota && valorCuota > 0 && (
                        <span className="mt-0.5 block text-[10px] text-white/40">
                          de {cop(valorCuota)}
                        </span>
                      )}
                    </td>
                    <td className="px-2 py-1.5">
                      <div className="flex items-center gap-1.5">
                        {f.pago?.comprobanteUrl && (
                          <a
                            href={f.pago.comprobanteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={f.pago.comprobanteNombre ?? 'Comprobante'}
                            className="font-semibold text-[var(--ac-primario)] hover:underline"
                          >
                            Ver
                          </a>
                        )}
                        <label
                          title="Subir comprobante"
                          className="inline-flex cursor-pointer items-center rounded-full p-1 text-white/60 hover:bg-white/10 hover:text-white"
                        >
                          {subiendo === f.concepto ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : (
                            <Upload className="size-3.5" />
                          )}
                          <input
                            type="file"
                            accept="image/*,application/pdf"
                            className="hidden"
                            disabled={subiendo !== null}
                            onChange={(ev) => {
                              void subirComprobante(
                                f.concepto,
                                ev.target.files?.[0]
                              );
                              ev.target.value = '';
                            }}
                          />
                        </label>
                        {f.pago && (
                          <button
                            type="button"
                            onClick={() =>
                              void verificar(f.pago!, !f.pago!.verificado)
                            }
                            title={
                              f.pago.verificado
                                ? 'Verificado (clic para quitar)'
                                : 'Marcar como verificado'
                            }
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                              f.pago.verificado
                                ? 'bg-emerald-500/15 text-emerald-400'
                                : 'text-white/40 hover:bg-white/10 hover:text-white'
                            }`}
                          >
                            <CheckCircle2 className="size-3.5" />
                            {f.pago.verificado ? 'Verificado' : 'Verificar'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {sinGuardar.length > 0 && (
          <div className="sticky bottom-0 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/50 bg-amber-100/90 px-4 py-2.5 text-sm font-medium text-amber-800 shadow-lg backdrop-blur">
            <span>
              Cambios sin guardar en:{' '}
              <strong>{sinGuardar.map((f) => f.concepto).join(', ')}</strong>
            </span>
            <span className="flex gap-2">
              <button
                type="button"
                disabled={guardando}
                onClick={() =>
                  setEdit(
                    Object.fromEntries(
                      base.map((f) => [f.concepto, f.editable])
                    )
                  )
                }
                className="h-9 rounded-full px-3 text-sm text-amber-800 hover:bg-amber-500/20"
              >
                Descartar
              </button>
              <button
                type="button"
                disabled={guardando}
                onClick={() => void guardarCambios()}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-[var(--ac-primario)] px-4 text-sm font-semibold text-[var(--ac-primario-texto)] disabled:opacity-50"
              >
                {guardando ? (
                  <Loader2 className="size-4 animate-spin" />
                ) : (
                  <Save className="size-4" />
                )}
                Guardar cambios
              </button>
            </span>
          </div>
        )}

        {data.recordatorios.length > 0 && (
          <details className="rounded-xl border border-white/10 px-4 py-2 text-xs text-white/70">
            <summary className="cursor-pointer font-semibold text-white">
              Recordatorios de cobro ({data.recordatorios.length})
            </summary>
            <ul className="mt-2 space-y-1">
              {data.recordatorios.map((r) => (
                <li key={`${r.concepto}-${r.hito}-${r.canal}`}>
                  {new Date(r.createdAt).toLocaleString('es-CO')} · {r.concepto}{' '}
                  ·{' '}
                  {r.hito < 0
                    ? `${-r.hito} días antes`
                    : r.hito === 0
                      ? 'día del vencimiento'
                      : `${r.hito} días de mora`}{' '}
                  · {r.canal} a {r.destino ?? '—'} ·{' '}
                  <span
                    className={
                      r.estado === 'enviado'
                        ? 'text-emerald-400'
                        : 'text-red-400'
                    }
                  >
                    {r.estado}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => {
              if (sinGuardar.length > 0) {
                toast.error('Guarda los cambios antes de generar la factura.');
                return;
              }
              setFactura(true);
            }}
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

// Retiro del estudiante (4.9): anula las cuotas posteriores a la fecha y
// muestra lo pagado de más con la devolución que corresponde según la
// política de la academia.
function RetiroEstudiante({
  slug,
  userId,
  retiro,
  aFavor,
  devolucionPorcentaje,
  onCambio,
}: {
  slug: string;
  userId: string;
  retiro: CarteraEstudiante['retiro'];
  aFavor: number;
  devolucionPorcentaje: number;
  onCambio: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [fecha, setFecha] = useState(hoy());
  const [motivo, setMotivo] = useState('');
  const [enviando, setEnviando] = useState(false);

  const enviarRetiro = async (cuerpo: { fecha: string; motivo?: string }) => {
    setEnviando(true);
    try {
      await enviar(`/api/academia/${slug}/estudiantes/retiro`, 'POST', {
        userId,
        ...cuerpo,
      });
      toast.success(
        cuerpo.fecha
          ? 'Estudiante retirado: las cuotas posteriores quedaron anuladas'
          : 'Retiro deshecho'
      );
      setAbierto(false);
      await onCambio();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  if (retiro) {
    const devolucion = Math.round((aFavor * devolucionPorcentaje) / 100);
    return (
      <div className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-sm text-rose-100">
        <div className="flex flex-wrap items-center gap-3">
          <span className="flex-1">
            <strong>Retirado desde el {fechaCol(retiro.fecha)}.</strong>{' '}
            {retiro.motivo} · Las cuotas posteriores están anuladas.
          </span>
          <button
            type="button"
            onClick={() => void enviarRetiro({ fecha: '' })}
            disabled={enviando}
            className="text-xs font-semibold text-white hover:underline disabled:opacity-50"
          >
            Deshacer retiro
          </button>
        </div>
        {aFavor > 0 && (
          <p className="mt-1 text-rose-100/80">
            Pagó {cop(aFavor)} de más por cuotas anuladas. Según la política de
            la academia ({devolucionPorcentaje} %), corresponde devolver{' '}
            <strong className="text-white">{cop(devolucion)}</strong>.
          </p>
        )}
      </div>
    );
  }

  if (!abierto) {
    return (
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className="text-xs font-semibold text-rose-300 hover:underline"
      >
        Retirar estudiante…
      </button>
    );
  }
  return (
    <div className="space-y-3 rounded-xl border border-rose-500/30 bg-rose-500/5 p-4">
      <p className="text-sm text-white/80">
        Las cuotas que vencen después de la fecha de retiro se anulan y salen
        del estado de cuenta y del reporte de cartera.
      </p>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs text-white/60">
          Fecha de retiro
          <input
            type="date"
            value={fecha}
            onChange={(e) => setFecha(e.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
          />
        </label>
        <label className="text-xs text-white/60 sm:col-span-2">
          Motivo
          <input
            value={motivo}
            onChange={(e) => setMotivo(e.target.value)}
            className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
          />
        </label>
      </div>
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setAbierto(false)}
          className="rounded-full px-4 py-2 text-sm text-white/70 hover:bg-white/10"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={() => void enviarRetiro({ fecha, motivo })}
          disabled={enviando || !fecha || motivo.trim().length < 3}
          className="inline-flex items-center gap-2 rounded-full bg-rose-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        >
          {enviando && <Loader2 className="size-4 animate-spin" />}
          Retirar
        </button>
      </div>
    </div>
  );
}

type Acuerdo = NonNullable<CarteraEstudiante['acuerdo']>;

// Acuerdo de pago (4.8): Finanzas propone reestructurar el saldo vencido en
// cuotas nuevas; el estudiante lo acepta desde su estado de cuenta.
function AcuerdoPagoAdmin({
  slug,
  userId,
  acuerdo,
  propuesto,
  vencido,
  onCambio,
}: {
  slug: string;
  userId: string;
  acuerdo: Acuerdo | null;
  propuesto: Acuerdo | null;
  vencido: number;
  onCambio: () => Promise<void>;
}) {
  const [abierto, setAbierto] = useState(false);
  const [numeroCuotas, setNumeroCuotas] = useState('3');
  const [primeraFecha, setPrimeraFecha] = useState(hoy());
  const [enviando, setEnviando] = useState(false);
  const api = `/api/academia/${slug}/estudiantes/acuerdo`;

  const pedir = async (
    metodo: 'POST' | 'DELETE',
    cuerpo: Record<string, unknown>,
    ok: string
  ) => {
    setEnviando(true);
    try {
      await enviar(api, metodo, { userId, ...cuerpo });
      toast.success(ok);
      setAbierto(false);
      await onCambio();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setEnviando(false);
    }
  };

  const lista = (a: Acuerdo) => (
    <ul className="mt-2 grid gap-1 text-xs sm:grid-cols-2">
      {a.cuotas.map((c) => (
        <li key={c.concepto} className="flex justify-between gap-2">
          <span>
            {c.concepto} · {fechaCol(c.fecha)}
          </span>
          <span className="font-semibold">{cop(c.valor)}</span>
        </li>
      ))}
    </ul>
  );

  const anular = (a: Acuerdo) => (
    <button
      type="button"
      onClick={() => void pedir('DELETE', { id: a.id }, 'Acuerdo anulado')}
      disabled={enviando}
      className="text-xs font-semibold text-white hover:underline disabled:opacity-50"
    >
      Anular
    </button>
  );

  return (
    <>
      {acuerdo && (
        <div className="rounded-xl border border-violet-500/30 bg-violet-500/10 px-4 py-3 text-sm text-violet-100">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex-1">
              <strong>Acuerdo de pago vigente</strong> por {cop(acuerdo.saldo)}{' '}
              ({acuerdo.originales.join(', ')} en acuerdo). Aceptado por{' '}
              {acuerdo.aceptadoNombre ?? '—'}
              {acuerdo.aceptadoAt &&
                ` el ${new Date(acuerdo.aceptadoAt).toLocaleString('es-CO', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}`}
              .
            </span>
            {anular(acuerdo)}
          </div>
          {lista(acuerdo)}
        </div>
      )}
      {propuesto && (
        <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-100">
          <div className="flex flex-wrap items-center gap-3">
            <span className="flex-1">
              <strong>Acuerdo propuesto</strong> por {cop(propuesto.saldo)}:
              esperando que el estudiante lo acepte desde su estado de cuenta.
            </span>
            {anular(propuesto)}
          </div>
          {lista(propuesto)}
        </div>
      )}
      {!acuerdo && vencido > 0 && !abierto && (
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="text-xs font-semibold text-violet-300 hover:underline"
        >
          {propuesto ? 'Proponer otro acuerdo…' : 'Proponer acuerdo de pago…'}
        </button>
      )}
      {!acuerdo && abierto && (
        <div className="space-y-3 rounded-xl border border-violet-500/30 bg-violet-500/5 p-4">
          <p className="text-sm text-white/80">
            El saldo vencido ({cop(vencido)}) se reparte en cuotas mensuales
            nuevas. Las cuotas vencidas quedan &quot;en acuerdo&quot; cuando el
            estudiante lo acepte.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="text-xs text-white/60">
              N.º de cuotas (1 a 24)
              <input
                type="number"
                min={1}
                max={24}
                value={numeroCuotas}
                onChange={(e) => setNumeroCuotas(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
              />
            </label>
            <label className="text-xs text-white/60">
              Primera cuota
              <input
                type="date"
                value={primeraFecha}
                min={hoy()}
                onChange={(e) => setPrimeraFecha(e.target.value)}
                className="mt-1 h-10 w-full rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-3 text-sm text-white"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAbierto(false)}
              className="rounded-full px-4 py-2 text-sm text-white/70 hover:bg-white/10"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={() =>
                void pedir(
                  'POST',
                  { numeroCuotas: Number(numeroCuotas), primeraFecha },
                  'Acuerdo propuesto: falta que el estudiante lo acepte'
                )
              }
              disabled={enviando || !numeroCuotas || !primeraFecha}
              className="inline-flex items-center gap-2 rounded-full bg-violet-500 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {enviando && <Loader2 className="size-4 animate-spin" />}
              Proponer
            </button>
          </div>
        </div>
      )}
    </>
  );
}

// Aplicar una plantilla de plan de pago (4.2) al estudiante.
function AplicarPlan({
  slug,
  userId,
  plan,
  onCambio,
}: {
  slug: string;
  userId: string;
  plan: CarteraEstudiante['plan'];
  onCambio: () => Promise<void>;
}) {
  const api = `/api/academia/${slug}/finanzas/planes`;
  const { data } = useSWR(api, async (u: string) => {
    const res = await fetch(u);
    const j = (await res.json().catch(() => ({}))) as {
      planes?: { id: number; nombre: string }[];
    };
    return j.planes ?? [];
  });
  const [aplicando, setAplicando] = useState(false);
  const aplicar = async (planId: number) => {
    setAplicando(true);
    try {
      await enviar(api, 'PUT', { userId, planId });
      toast.success('Plan aplicado');
      await onCambio();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAplicando(false);
    }
  };
  const reglas = [
    plan.cuotaInicial ? `cuota inicial ${cop(plan.cuotaInicial)}` : null,
    plan.periodicidad === 'quincenal' ? 'quincenal' : 'mensual',
    plan.diaVencimiento ? `vence el día ${plan.diaVencimiento}` : null,
  ]
    .filter(Boolean)
    .join(' · ');
  return (
    <div className="flex flex-wrap items-center gap-2 rounded-xl border border-white/10 bg-[var(--ac-superficie)] px-4 py-2.5 text-sm text-white/80">
      <span className="flex-1">Plan: {reglas}</span>
      {!!data?.length && (
        <select
          value=""
          disabled={aplicando}
          onChange={(e) => {
            const id = Number(e.target.value);
            if (id) void aplicar(id);
          }}
          className="h-9 rounded-lg border border-white/15 bg-[var(--ac-fondo)] px-2 text-sm text-white"
        >
          <option value="">Aplicar plan de pago…</option>
          {data.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nombre}
            </option>
          ))}
        </select>
      )}
      {aplicando && <Loader2 className="size-4 animate-spin" />}
    </div>
  );
}
