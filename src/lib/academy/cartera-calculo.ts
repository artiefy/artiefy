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
    if (ultima) return sumarMeses(ultima.fecha, i - ultima.i);
    if (primera >= 0) return sumarMeses(guardadas[primera]!, i - primera);
    return inicio ? sumarMeses(inicio, i) : '';
  });
}

export type EstadoCuota = 'pagada' | 'parcial' | 'vencida' | 'pendiente';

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
}

export function calcularCartera(
  d: DatosCartera,
  hoy = hoyBogota()
): ResumenCartera {
  const valorCuota =
    d.numeroCuotas > 0 ? Math.round(d.valorPrograma / d.numeroCuotas) : 0;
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

  const cuotas: CuotaCalculada[] = fechas.map((programada, i) => {
    const concepto = `Cuota ${i + 1}`;
    const pago = pagoDe(concepto);
    // La última cuota absorbe el redondeo para sumar el valor exacto.
    const valor =
      i === d.numeroCuotas - 1
        ? Math.max(d.valorPrograma - valorCuota * (d.numeroCuotas - 1), 0)
        : valorCuota;
    const pagado = i === fechas.length - 1 ? bolsa : Math.min(bolsa, valor);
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

  const pagado = cuotas.reduce((t, c) => t + c.pagado, 0);
  return {
    cuotas,
    valorCuota,
    pagado,
    saldo: Math.max(d.valorPrograma - pagado, 0),
    vencido: cuotas
      .filter((c) => c.estado === 'vencida')
      .reduce((t, c) => t + c.saldo, 0),
    proxima: cuotas.find((c) => c.saldo > 0) ?? null,
    diasMora: Math.max(0, ...cuotas.map((c) => c.diasVencida)),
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
