import {
  type EstadoCuota,
  type ResumenCartera,
} from '~/lib/academy/cartera-calculo';

// Estado de cuenta del estudiante de una academia (requisito 4.5): valor del
// programa, pagado, saldo, la próxima cuota y la tabla de cuotas con su
// estado. Solo lectura: los pagos los registra la academia.

const cop = (n: number) =>
  `$ ${Math.round(n).toLocaleString('es-CO', { maximumFractionDigits: 0 })}`;
const fecha = (f: string | null) =>
  f
    ? new Date(`${f.slice(0, 10)}T12:00:00`).toLocaleDateString('es-CO', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      })
    : '—';

const ESTADO: Record<EstadoCuota, { texto: string; clase: string }> = {
  pagada: {
    texto: 'Pagada',
    clase: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
  parcial: {
    texto: 'Abono',
    clase: 'bg-sky-500/15 text-sky-600 dark:text-sky-400',
  },
  vencida: {
    texto: 'Vencida',
    clase: 'bg-red-500/15 text-red-600 dark:text-red-400',
  },
  pendiente: { texto: 'Pendiente', clase: 'bg-muted text-muted-foreground' },
  en_acuerdo: {
    texto: 'En acuerdo',
    clase: 'bg-violet-500/15 text-violet-600 dark:text-violet-400',
  },
};

export function EstadoCuentaAula({
  nombreAcademia,
  programa,
  valorPrograma,
  resumen,
  aceptacion,
  descuento = 0,
  recargo,
  retiro,
  recibos = [],
  pagar,
}: {
  nombreAcademia: string;
  programa: string | null;
  valorPrograma: number;
  // Descuentos y becas aprobados (4.4).
  descuento?: number;
  // Recargo por mora de las cuotas vencidas (4.7).
  recargo?: { total: number; porCuota: Record<string, number> };
  // Retiro (4.9): las cuotas posteriores ya no aparecen.
  retiro?: { fecha: string } | null;
  // Botón «Pagar ahora» con PayU de la academia (4.5).
  pagar?: React.ReactNode;
  // Recibos de pago (6.5).
  recibos?: {
    id: number;
    consecutivo: number;
    concepto: string;
    monto: number;
    fecha: string;
    url: string;
  }[];
  resumen: ResumenCartera;
  // Aceptación en línea del plan (4.3).
  aceptacion?: React.ReactNode;
}) {
  const { cuotas, pagado, saldo, vencido, proxima } = resumen;

  return (
    <main className="relative pt-10 pb-12 lg:pt-14 lg:pb-20">
      <div className="mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        <h1 className="text-2xl font-bold text-foreground sm:text-3xl">
          Estado de cuenta
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {programa ? `${programa} · ` : ''}
          {nombreAcademia}
        </p>

        {!valorPrograma ? (
          <p className="mt-8 rounded-2xl border border-border/60 bg-card/40 p-8 text-center text-muted-foreground">
            Todavía no tienes un plan de pagos registrado. Si crees que es un
            error, comunícate con la academia.
          </p>
        ) : (
          <>
            {aceptacion}
            {retiro && (
              <div className="mt-6 rounded-2xl border border-border/60 bg-card/40 p-4 text-sm text-foreground">
                Te retiraste del programa el {fecha(retiro.fecha)}. Las cuotas
                posteriores quedaron anuladas.
              </div>
            )}
            {vencido > 0 && (
              <div className="mt-6 rounded-2xl border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-700 dark:text-red-300">
                Tienes <strong>{cop(vencido)}</strong> en cuotas vencidas
                {recargo?.total
                  ? ` y ${cop(recargo.total)} de recargo por mora`
                  : ''}
                . Comunícate con la academia para ponerte al día o acordar un
                plan de pago.
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                [
                  retiro
                    ? 'Valor hasta el retiro'
                    : descuento
                      ? 'Valor con descuento'
                      : 'Valor del programa',
                  cop(resumen.valorTotal),
                  'text-foreground',
                ],
                [
                  'Pagado',
                  cop(pagado),
                  'text-emerald-600 dark:text-emerald-400',
                ],
                ['Saldo', cop(saldo), 'text-foreground'],
                [
                  'Vencido',
                  cop(vencido),
                  vencido > 0
                    ? 'text-red-600 dark:text-red-400'
                    : 'text-muted-foreground',
                ],
              ].map(([etiqueta, valor, clase]) => (
                <div
                  key={etiqueta}
                  className="rounded-2xl border border-border/60 bg-card/40 p-4"
                >
                  <p className="text-xs text-muted-foreground uppercase">
                    {etiqueta}
                  </p>
                  <p className={`mt-1 text-lg font-bold ${clase}`}>{valor}</p>
                </div>
              ))}
            </div>

            {descuento > 0 && (
              <p className="mt-3 text-sm text-muted-foreground">
                Valor del programa {cop(valorPrograma)} · descuentos y becas
                aprobados <strong>−{cop(descuento)}</strong>.
              </p>
            )}

            <div className="mt-3 rounded-2xl border border-border/60 bg-card/40 px-4 py-3 text-sm text-foreground">
              {proxima ? (
                <>
                  <strong>Próximo pago:</strong> {proxima.concepto} ·{' '}
                  {cop(proxima.saldo)}
                  {proxima.programada &&
                    ` · ${proxima.estado === 'vencida' ? 'venció' : 'vence'} el ${fecha(proxima.programada)}`}
                  {pagar && <div className="mt-3">{pagar}</div>}
                </>
              ) : (
                <strong className="text-emerald-600 dark:text-emerald-400">
                  ¡Programa pagado completo!
                </strong>
              )}
            </div>

            <div className="mt-6 overflow-x-auto rounded-2xl border border-border/60">
              <table className="w-full min-w-[560px] text-sm">
                <thead className="bg-card/60 text-left text-xs text-muted-foreground uppercase">
                  <tr>
                    <th className="px-4 py-3">Cuota</th>
                    <th className="px-4 py-3">Vence</th>
                    <th className="px-4 py-3 text-right">Valor</th>
                    <th className="px-4 py-3 text-right">Pagado</th>
                    <th className="px-4 py-3">Fecha de pago</th>
                    <th className="px-4 py-3">Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {cuotas.map((c) => (
                    <tr key={c.concepto} className="border-t border-border/40">
                      <td className="px-4 py-2.5 font-medium text-foreground">
                        {c.concepto}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {fecha(c.programada || null)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground">
                        {cop(c.valor)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-foreground">
                        {c.pagado ? cop(c.pagado) : '—'}
                      </td>
                      <td className="px-4 py-2.5 text-muted-foreground">
                        {fecha(c.fechaPago)}
                      </td>
                      <td className="px-4 py-2.5">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${ESTADO[c.estado].clase}`}
                        >
                          {ESTADO[c.estado].texto}
                          {c.estado === 'vencida' &&
                            ` · ${c.diasVencida} día${c.diasVencida === 1 ? '' : 's'}`}
                        </span>
                        {!!recargo?.porCuota[c.concepto] && (
                          <span className="ml-2 text-xs text-red-600 dark:text-red-400">
                            + {cop(recargo.porCuota[c.concepto]!)} de recargo
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              Los pagos los registra la academia. Si hiciste un pago que no
              aparece, envíale tu comprobante.
            </p>
            {recibos.length > 0 && (
              <div className="mt-6">
                <h2 className="text-lg font-semibold text-foreground">
                  Recibos
                </h2>
                <ul className="mt-2 divide-y divide-border/40 rounded-2xl border border-border/60">
                  {recibos.map((r) => (
                    <li
                      key={r.id}
                      className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm"
                    >
                      <span className="font-medium text-foreground">
                        N.º {r.consecutivo}
                      </span>
                      <span className="flex-1 text-muted-foreground">
                        {r.concepto} · {fecha(r.fecha)}
                      </span>
                      <span className="text-foreground">{cop(r.monto)}</span>
                      <a
                        href={r.url}
                        className="font-semibold text-primary hover:underline"
                      >
                        Descargar PDF
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </main>
  );
}
