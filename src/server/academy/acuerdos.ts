import { and, desc, eq, inArray } from 'drizzle-orm';

import {
  calcularCartera,
  hoyBogota,
  sumarMeses,
} from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import { academyAcuerdosPago, type CuotaAcuerdo } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { puedeAprobarDescuentos } from './descuentos';
import { registrarLog } from './logs';

import 'server-only';

// Acuerdos de pago (requisito 4.8). Finanzas reestructura el saldo vencido
// del estudiante en cuotas nuevas ("Acuerdo 1", "Acuerdo 2"…). Queda
// "propuesto" hasta que el estudiante (o su acudiente) lo acepta en línea;
// entonces las cuotas originales pasan a "en acuerdo", dejan de contar para
// la mora y el estudiante vuelve a estar al día mientras pague las nuevas.

export type AcuerdoPago = typeof academyAcuerdosPago.$inferSelect;

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Acuerdos vigentes del estudiante: el aceptado y el propuesto, si hay. */
export async function acuerdosDe(
  academyId: number,
  userId: string
): Promise<{ aceptado: AcuerdoPago | null; propuesto: AcuerdoPago | null }> {
  const filas = await db
    .select()
    .from(academyAcuerdosPago)
    .where(
      and(
        eq(academyAcuerdosPago.academyId, academyId),
        eq(academyAcuerdosPago.userId, userId),
        inArray(academyAcuerdosPago.estado, ['propuesto', 'aceptado'])
      )
    )
    .orderBy(desc(academyAcuerdosPago.createdAt))
    // SQL pendiente: sin acuerdos.
    .catch(() => []);
  return {
    aceptado: filas.find((f) => f.estado === 'aceptado') ?? null,
    propuesto: filas.find((f) => f.estado === 'propuesto') ?? null,
  };
}

/** Acuerdos aceptados de toda la academia (para el reporte de cartera). */
export async function acuerdosAceptados(academyId: number) {
  const filas = await db
    .select({
      userId: academyAcuerdosPago.userId,
      originales: academyAcuerdosPago.originales,
      cuotas: academyAcuerdosPago.cuotas,
      createdAt: academyAcuerdosPago.createdAt,
    })
    .from(academyAcuerdosPago)
    .where(
      and(
        eq(academyAcuerdosPago.academyId, academyId),
        eq(academyAcuerdosPago.estado, 'aceptado')
      )
    )
    .orderBy(desc(academyAcuerdosPago.createdAt))
    .catch(() => []);
  const mapa = new Map<
    string,
    { originales: string[]; cuotas: CuotaAcuerdo[] }
  >();
  for (const f of filas) {
    if (!mapa.has(f.userId)) mapa.set(f.userId, f);
  }
  return mapa;
}

/**
 * Finanzas propone un acuerdo: el saldo vencido de hoy en `numeroCuotas`
 * cuotas mensuales desde `primeraFecha`. Mientras haya un acuerdo aceptado
 * no se propone otro (hay que anularlo antes, y solo si no tiene pagos).
 */
export async function proponerAcuerdo(
  academyId: number,
  userId: string,
  actor: string,
  body: Record<string, unknown>,
  // Cartera del estudiante (ya con descuentos, retiro y acuerdo vigente).
  cartera: {
    valorNeto: number;
    numeroCuotas: number;
    fechaInicio: string | null;
    programadas: Record<string, string>;
    pagos: Parameters<typeof calcularCartera>[0]['pagos'];
    fechaRetiro: string | null;
    plan?: Parameters<typeof calcularCartera>[0]['plan'];
  }
) {
  if (!(await puedeAprobarDescuentos(academyId, actor))) {
    throw new ErrorAcademia(
      'Solo una cuenta con permiso Finanzas puede hacer acuerdos de pago.',
      403
    );
  }
  const numeroCuotas = Number(body.numeroCuotas);
  if (
    !Number.isInteger(numeroCuotas) ||
    numeroCuotas < 1 ||
    numeroCuotas > 24
  ) {
    throw new ErrorAcademia('El acuerdo va de 1 a 24 cuotas.');
  }
  const primeraFecha =
    typeof body.primeraFecha === 'string' ? body.primeraFecha : '';
  if (!FECHA_RE.test(primeraFecha) || primeraFecha < hoyBogota()) {
    throw new ErrorAcademia('La primera cuota debe ser de hoy en adelante.');
  }

  const { aceptado } = await acuerdosDe(academyId, userId);
  if (aceptado) {
    throw new ErrorAcademia(
      'El estudiante ya tiene un acuerdo de pago vigente. Anúlalo antes de proponer otro.'
    );
  }
  const resumen = calcularCartera({
    valorPrograma: cartera.valorNeto,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.fechaInicio,
    programadas: cartera.programadas,
    pagos: cartera.pagos,
    fechaRetiro: cartera.fechaRetiro,
    plan: cartera.plan,
  });
  const vencidas = resumen.cuotas.filter((c) => c.estado === 'vencida');
  const saldo = vencidas.reduce((t, c) => t + c.saldo, 0);
  if (saldo <= 0) {
    throw new ErrorAcademia('El estudiante no tiene saldo vencido.');
  }

  // La numeración sigue la de acuerdos anteriores (anulados) para que un
  // pago viejo nunca caiga en una cuota nueva.
  const anteriores = await db
    .select({ cuotas: academyAcuerdosPago.cuotas })
    .from(academyAcuerdosPago)
    .where(
      and(
        eq(academyAcuerdosPago.academyId, academyId),
        eq(academyAcuerdosPago.userId, userId)
      )
    );
  const inicio = anteriores.reduce((t, a) => t + a.cuotas.length, 0);
  const valorCuota = Math.floor(saldo / numeroCuotas);
  const cuotas: CuotaAcuerdo[] = Array.from(
    { length: numeroCuotas },
    (_, i) => ({
      concepto: `Acuerdo ${inicio + i + 1}`,
      fecha: sumarMeses(primeraFecha, i),
      // La última absorbe el redondeo.
      valor:
        i === numeroCuotas - 1
          ? saldo - valorCuota * (numeroCuotas - 1)
          : valorCuota,
    })
  );
  const originales = vencidas.map((c) => c.concepto);

  // Solo un propuesto a la vez.
  await db
    .update(academyAcuerdosPago)
    .set({ estado: 'anulado', anuladoPor: actor, anuladoAt: new Date() })
    .where(
      and(
        eq(academyAcuerdosPago.academyId, academyId),
        eq(academyAcuerdosPago.userId, userId),
        eq(academyAcuerdosPago.estado, 'propuesto')
      )
    );
  const [nuevo] = await db
    .insert(academyAcuerdosPago)
    .values({
      academyId,
      userId,
      originales,
      cuotas,
      saldo,
      creadoPor: actor,
    })
    .returning({ id: academyAcuerdosPago.id });
  await registrarLog(
    academyId,
    'Acuerdo de pago propuesto',
    `${userId}: ${saldo} en ${numeroCuotas} cuota(s) desde ${primeraFecha}`
  );
  return nuevo!.id;
}

/** El estudiante (o su acudiente) acepta el acuerdo propuesto. */
export async function aceptarAcuerdo(
  academyId: number,
  userId: string,
  entrada: { nombre: unknown; ip: string | null }
) {
  const { aceptado, propuesto } = await acuerdosDe(academyId, userId);
  if (!propuesto) throw new ErrorAcademia('No tienes un acuerdo por aceptar.');
  if (aceptado) {
    throw new ErrorAcademia('Ya tienes un acuerdo de pago vigente.');
  }
  const nombre =
    typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '';
  if (nombre.length < 3) {
    throw new ErrorAcademia('Escribe el nombre completo de quien acepta.');
  }
  await db
    .update(academyAcuerdosPago)
    .set({
      estado: 'aceptado',
      aceptadoAt: new Date(),
      aceptadoNombre: nombre.slice(0, 200),
      aceptadoIp: entrada.ip?.slice(0, 100) ?? null,
    })
    .where(eq(academyAcuerdosPago.id, propuesto.id));
  await registrarLog(
    academyId,
    'Acuerdo de pago aceptado',
    `${userId} (acuerdo #${propuesto.id}) por ${nombre}`
  );
  return propuesto.id;
}

/**
 * Finanzas anula un acuerdo (propuesto o aceptado). Uno aceptado con pagos
 * registrados en sus cuotas no se anula: esos pagos quedarían sin cuota.
 */
export async function anularAcuerdo(
  academyId: number,
  actor: string,
  id: number,
  pagos: { concepto: string; estado: string }[]
) {
  if (!(await puedeAprobarDescuentos(academyId, actor))) {
    throw new ErrorAcademia(
      'Solo una cuenta con permiso Finanzas puede anular acuerdos.',
      403
    );
  }
  const [acuerdo] = await db
    .select({ cuotas: academyAcuerdosPago.cuotas })
    .from(academyAcuerdosPago)
    .where(
      and(
        eq(academyAcuerdosPago.id, id),
        eq(academyAcuerdosPago.academyId, academyId)
      )
    )
    .limit(1);
  if (!acuerdo) throw new ErrorAcademia('Acuerdo no encontrado', 404);
  const conceptos = acuerdo.cuotas.map((c) => c.concepto.toUpperCase());
  if (
    pagos.some(
      (p) =>
        p.estado === 'pagado' && conceptos.includes(p.concepto.toUpperCase())
    )
  ) {
    throw new ErrorAcademia(
      'Este acuerdo ya tiene pagos registrados: no se puede anular.'
    );
  }
  const [fila] = await db
    .update(academyAcuerdosPago)
    .set({ estado: 'anulado', anuladoPor: actor, anuladoAt: new Date() })
    .where(
      and(
        eq(academyAcuerdosPago.id, id),
        eq(academyAcuerdosPago.academyId, academyId),
        inArray(academyAcuerdosPago.estado, ['propuesto', 'aceptado'])
      )
    )
    .returning({ userId: academyAcuerdosPago.userId });
  if (!fila) throw new ErrorAcademia('Acuerdo no encontrado', 404);
  await registrarLog(
    academyId,
    'Acuerdo de pago anulado',
    `#${id} · ${fila.userId}`
  );
}
