// Cálculos de la cartera de un estudiante de academia, compartidos por el
// panel del super-admin, el estado de cuenta del estudiante y el estado de
// mora. Sin dependencias de servidor: se usa en cliente y servidor.

export const CONCEPTOS_ESPECIALES = [
  'PÓLIZA Y CARNET',
  'UNIFORME',
  'DERECHOS DE GRADO',
];

const FECHA_RE = /^\d{4}-\d{2}-\d{2}/;

/** Hoy en Colombia como AAAA-MM-DD. */
export function hoyBogota(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Bogota',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

/**
 * Suma meses a una fecha AAAA-MM-DD conservando el día (31 ene + 1 mes →
 * 28 o 29 feb).
 */
export function sumarMeses(iso: string, meses: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return '';
  const mes0 = m - 1 + meses;
  const anio = a + Math.floor(mes0 / 12);
  const mes = ((mes0 % 12) + 12) % 12;
  const ultimo = new Date(anio, mes + 1, 0).getDate();
  return `${anio}-${String(mes + 1).padStart(2, '0')}-${String(Math.min(d, ultimo)).padStart(2, '0')}`;
}

/** Días entre dos fechas AAAA-MM-DD (b − a). */
export function diasEntre(a: string, b: string): number {
  const ms = (f: string) => {
    const [y, m, d] = f.slice(0, 10).split('-').map(Number);
    return Date.UTC(y!, m! - 1, d!);
  };
  return Math.round((ms(b) - ms(a)) / 86_400_000);
}

export interface PagoCartera {
  concepto: string;
  monto: number;
  fecha: string;
  metodo: string | null;
  estado: string;
}

export interface DatosCartera {
  valorPrograma: number;
  numeroCuotas: number;
  fechaInicio: string | null;
  programadas: Record<string, string>;
  pagos: PagoCartera[];
  // Retiro (4.9): las cuotas que vencen después de esta fecha se anulan.
  fechaRetiro?: string | null;
  // Acuerdo de pago aceptado (4.8): las cuotas originales quedan "en
  // acuerdo" y su saldo se paga con las cuotas del acuerdo.
  acuerdo?: {
    originales: string[];
    cuotas: { concepto: string; fecha: string; valor: number }[];
  } | null;
  // Plan de pago (4.2): cuota inicial (Cuota 1 con otro valor), cada
  // cuánto vencen las demás y el día del mes en que vencen.
  plan?: PlanCuotas | null;
}

export interface PlanCuotas {
  cuotaInicial?: number;
  periodicidad?: 'mensual' | 'quincenal';
  diaVencimiento?: number | null;
}

/** Suma días a AAAA-MM-DD. */
export function sumarDias(iso: string, dias: number): string {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number);
  if (!a || !m || !d) return '';
  return new Date(Date.UTC(a, m - 1, d + dias)).toISOString().slice(0, 10);
}

/** La fecha `k` periodos después de `base`, según el plan. */
function avanzar(base: string, k: number, plan?: PlanCuotas | null): string {
  if (!base) return '';
  if (plan?.periodicidad === 'quincenal') return sumarDias(base, 15 * k);
  const f = sumarMeses(base, k);
  const dia = plan?.diaVencimiento;
  if (!f || !dia || k === 0) return f;
  // Día de vencimiento fijo (si el mes es más corto, su último día).
  const [a, m] = f.split('-').map(Number);
  const ultimo = new Date(a!, m!, 0).getDate();
  return `${f.slice(0, 8)}${String(Math.min(dia, ultimo)).padStart(2, '0')}`;
}

/**
 * Fechas programadas de las cuotas: las guardadas; las que faltan, mes a mes
 * desde la cuota anterior con fecha (o desde la primera con fecha, o desde la
 * fecha de inicio). Mismo cálculo que la cartera del super-admin.
 */
export function fechasProgramadas(d: DatosCartera): string[] {
  const n = d.numeroCuotas;
  const guardadas = Array.from(
    { length: n },
    (_, i) => d.programadas[`Cuota ${i + 1}`] ?? ''
  );
  const primera = guardadas.findIndex(Boolean);
  const inicio =
    d.fechaInicio && FECHA_RE.test(d.fechaInicio)
      ? d.fechaInicio.slice(0, 10)
      : '';
  let ultima: { fecha: string; i: number } | null = null;
  return guardadas.map((g, i) => {
    if (g) {
      ultima = { fecha: g, i };
      return g;
    }
    if (ultima) return avanzar(ultima.fecha, i - ultima.i, d.plan);
    if (primera >= 0) return avanzar(guardadas[primera]!, i - primera, d.plan);
    return inicio ? avanzar(inicio, i, d.plan) : '';
  });
}

export type EstadoCuota =
  | 'pagada'
  | 'parcial'
  | 'vencida'
  | 'pendiente'
  | 'en_acuerdo';

export interface CuotaCalculada {
  concepto: string;
  nro: number;
  programada: string;
  pagado: number;
  valor: number;
  saldo: number;
  fechaPago: string | null;
  metodo: string | null;
  estado: EstadoCuota;
  diasVencida: number;
}

export interface ResumenCartera {
  cuotas: CuotaCalculada[];
  valorCuota: number;
  pagado: number;
  saldo: number;
  vencido: number;
  proxima: CuotaCalculada | null;
  // Días de mora de la cuota vencida más antigua (0 si está al día).
  diasMora: number;
  // Suma de las cuotas vigentes (el valor del plan, o menos si se retiró).
  valorTotal: number;
  // Retiro (4.9): lo pagado de más sobre las cuotas que quedaron.
  aFavor: number;
  retirado: boolean;
}

export function calcularCartera(
  d: DatosCartera,
  hoy = hoyBogota()
): ResumenCartera {
  // Cuota inicial (4.2): la Cuota 1 vale eso y el resto se reparte en las
  // demás; la última absorbe el redondeo para sumar el valor exacto.
  const inicial =
    d.numeroCuotas > 1 && (d.plan?.cuotaInicial ?? 0) > 0
      ? Math.min(d.plan!.cuotaInicial!, d.valorPrograma)
      : 0;
  const valorCuota =
    d.numeroCuotas > 0
      ? inicial
        ? Math.round((d.valorPrograma - inicial) / (d.numeroCuotas - 1))
        : Math.round(d.valorPrograma / d.numeroCuotas)
      : 0;
  const fechas = fechasProgramadas(d);
  const pagoDe = (concepto: string) =>
    d.pagos
      .filter(
        (p) =>
          p.estado === 'pagado' &&
          p.concepto.toUpperCase() === concepto.toUpperCase()
      )
      .at(-1);

  // Abonos (4.6): todo lo pagado en cuotas se aplica en orden, primero a la
  // cuota más antigua; lo que sobra de una cuota pasa a la siguiente.
  let bolsa = fechas.reduce(
    (t, _f, i) => t + (pagoDe(`Cuota ${i + 1}`)?.monto ?? 0),
    0
  );

  // Retiro (4.9): solo quedan las cuotas que vencían hasta el retiro; las
  // demás desaparecen del estado de cuenta y de la cartera.
  const retiro =
    d.fechaRetiro && FECHA_RE.test(d.fechaRetiro)
      ? d.fechaRetiro.slice(0, 10)
      : null;
  const vigentes = fechas
    .map((programada, i) => ({ programada, i }))
    .filter(
      ({ programada }) => !retiro || (programada && programada <= retiro)
    );

  const cuotas: CuotaCalculada[] = vigentes.map(({ programada, i }, k) => {
    const concepto = `Cuota ${i + 1}`;
    const pago = pagoDe(concepto);
    // La última cuota absorbe el redondeo para sumar el valor exacto.
    const valor =
      inicial && i === 0
        ? inicial
        : i === d.numeroCuotas - 1
          ? Math.max(
              d.valorPrograma -
                inicial -
                valorCuota * (d.numeroCuotas - 1 - (inicial ? 1 : 0)),
              0
            )
          : valorCuota;
    // Sin retiro, la última cuota recibe lo que sobre; con retiro, lo que
    // sobra queda a favor del estudiante.
    const pagado =
      !retiro && k === vigentes.length - 1 ? bolsa : Math.min(bolsa, valor);
    bolsa -= pagado;
    const saldo = Math.max(valor - pagado, 0);
    const vence = programada && saldo > 0 && programada < hoy;
    return {
      concepto,
      nro: i + 1,
      programada,
      pagado,
      valor,
      saldo,
      fechaPago: pago?.fecha?.slice(0, 10) ?? null,
      metodo: pago?.metodo ?? null,
      estado:
        valor > 0 && saldo === 0
          ? 'pagada'
          : vence
            ? 'vencida'
            : pagado > 0
              ? 'parcial'
              : 'pendiente',
      diasVencida: vence ? diasEntre(programada, hoy) : 0,
    };
  });

  const valorTotal = retiro
    ? cuotas.reduce((t, c) => t + c.valor, 0)
    : d.valorPrograma;

  // Acuerdo de pago (4.8): las originales dejan de estar vencidas (no
  // cuentan para la mora) y su saldo se cobra en las cuotas del acuerdo,
  // con sus propios abonos en orden.
  const acuerdo = d.acuerdo?.cuotas.length ? d.acuerdo : null;
  let cuotasAcuerdo: CuotaCalculada[] = [];
  if (acuerdo) {
    for (const c of cuotas) {
      if (c.saldo > 0 && acuerdo.originales.includes(c.concepto)) {
        c.estado = 'en_acuerdo';
        c.diasVencida = 0;
      }
    }
    let bolsaAcuerdo = acuerdo.cuotas.reduce(
      (t, c) => t + (pagoDe(c.concepto)?.monto ?? 0),
      0
    );
    cuotasAcuerdo = acuerdo.cuotas.map((c, k) => {
      const pago = pagoDe(c.concepto);
      const pagadoC =
        k === acuerdo.cuotas.length - 1
          ? bolsaAcuerdo
          : Math.min(bolsaAcuerdo, c.valor);
      bolsaAcuerdo -= pagadoC;
      const saldoC = Math.max(c.valor - pagadoC, 0);
      const vence = !!c.fecha && saldoC > 0 && c.fecha < hoy;
      return {
        concepto: c.concepto,
        nro: k + 1,
        programada: c.fecha,
        pagado: pagadoC,
        valor: c.valor,
        saldo: saldoC,
        fechaPago: pago?.fecha?.slice(0, 10) ?? null,
        metodo: pago?.metodo ?? null,
        estado:
          saldoC === 0
            ? 'pagada'
            : vence
              ? 'vencida'
              : pagadoC > 0
                ? 'parcial'
                : 'pendiente',
        diasVencida: vence ? diasEntre(c.fecha, hoy) : 0,
      };
    });
  }

  const todas = [...cuotas, ...cuotasAcuerdo];
  const pagado = todas.reduce((t, c) => t + c.pagado, 0);
  const saldo = acuerdo
    ? todas
        .filter((c) => c.estado !== 'en_acuerdo')
        .reduce((t, c) => t + c.saldo, 0)
    : Math.max(valorTotal - pagado, 0);
  return {
    cuotas: todas,
    valorCuota,
    pagado,
    saldo,
    valorTotal,
    aFavor: retiro ? bolsa : 0,
    retirado: !!retiro,
    vencido: todas
      .filter((c) => c.estado === 'vencida')
      .reduce((t, c) => t + c.saldo, 0),
    proxima:
      todas
        .filter((c) => c.saldo > 0 && c.estado !== 'en_acuerdo')
        .sort((a, b) =>
          (a.programada || '9999').localeCompare(b.programada || '9999')
        )[0] ?? null,
    diasMora: Math.max(0, ...todas.map((c) => c.diasVencida)),
  };
}

// ------------------------------------------------------------- Mora ---

export type EstadoMora = 'al_dia' | 'gracia' | 'restringido' | 'suspendido';

// Valores por defecto (requisito 5): con una cuota que vence el 1 de marzo,
// del 2 al 5 está en gracia, el 6 pasa a restringido y el 31 a suspendido.
export const MORA_POR_DEFECTO = { restringidoDesde: 5, suspendidoDesde: 30 };

export function estadoMoraPorDias(
  dias: number,
  config = MORA_POR_DEFECTO
): EstadoMora {
  if (dias <= 0) return 'al_dia';
  if (dias >= config.suspendidoDesde) return 'suspendido';
  if (dias >= config.restringidoDesde) return 'restringido';
  return 'gracia';
}

// ---------------------------------------------------- Recargo (4.7) ---

export interface ReglaRecargo {
  tipo: 'ninguno' | 'fijo' | 'interes';
  // Pesos por cuota vencida (fijo).
  valor: number;
  // Interés de mora efectivo anual en % (interés).
  tasaEa: number;
}

/**
 * Recargo por mora de las cuotas vencidas: un valor fijo por cuota vencida
 * o interés sobre el saldo de cada una por los días de atraso, a la tasa
 * efectiva anual configurada (que nunca pasa de la usura).
 */
export function recargoMora(
  cuotas: Pick<
    CuotaCalculada,
    'concepto' | 'estado' | 'saldo' | 'diasVencida'
  >[],
  regla: ReglaRecargo | null | undefined
): { total: number; porCuota: Record<string, number> } {
  const porCuota: Record<string, number> = {};
  if (!regla || regla.tipo === 'ninguno') return { total: 0, porCuota };
  for (const c of cuotas) {
    if (c.estado !== 'vencida' || c.saldo <= 0) continue;
    const r =
      regla.tipo === 'fijo'
        ? regla.valor
        : Math.round(
            c.saldo *
              (Math.pow(1 + regla.tasaEa / 100, c.diasVencida / 365) - 1)
          );
    if (r > 0) porCuota[c.concepto] = r;
  }
  return {
    total: Object.values(porCuota).reduce((t, n) => t + n, 0),
    porCuota,
  };
}
