import { and, desc, eq } from 'drizzle-orm';

import { calcularCartera } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import {
  academyPlanAceptaciones,
  type CuotaAceptada,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { carteraEstudiante } from './cartera';

import 'server-only';

// Aceptación del plan de pago (requisito 4.3). El estudiante, o su acudiente,
// acepta en línea el cronograma de cuotas vigente. Se guarda quién, fecha y
// hora, IP, navegador, la versión y el texto de los términos y el cronograma
// tal como se aceptó (aunque luego cambie). Si la academia cambia el plan
// (valor, cuotas o fechas), se vuelve a pedir la aceptación.

export const VERSION_TERMINOS_PLAN = 'plan-1';

const cop = (n: number) => `$ ${Math.round(n).toLocaleString('es-CO')}`;

export function terminosPlan(
  nombreAcademia: string,
  valorTotal: number,
  cuotas: number
) {
  return [
    `Acepto el plan de pago del programa con ${nombreAcademia} por un valor total de ${cop(valorTotal)}, en ${cuotas} cuota${cuotas === 1 ? '' : 's'}, con los valores y fechas de vencimiento del cronograma.`,
    'Me comprometo a pagar cada cuota a más tardar en su fecha de vencimiento. Los pagos parciales se aplican primero a la cuota vencida más antigua.',
    'El atraso en los pagos puede restringir el acceso a la plataforma según las reglas de mora de la academia. El acceso al historial académico y a los certificados ya emitidos no se restringe.',
    'Cualquier cambio del plan (valor, número de cuotas o fechas) requiere una nueva aceptación.',
  ].join('\n\n');
}

/** Cronograma vigente del estudiante (vacío si no tiene plan). */
export function cronogramaDe(
  cartera: Awaited<ReturnType<typeof carteraEstudiante>>
): CuotaAceptada[] {
  // Sin plan, o becado al 100 %: no hay nada que aceptar.
  if (!cartera.valorNeto) return [];
  return calcularCartera({
    valorPrograma: cartera.valorNeto,
    numeroCuotas: cartera.numeroCuotas,
    fechaInicio: cartera.estudiante.fechaInicio,
    programadas: cartera.programadas,
    pagos: [],
    fechaRetiro: cartera.retiro?.fecha,
    plan: cartera.plan,
  }).cuotas.map((c) => ({
    concepto: c.concepto,
    fecha: c.programada,
    valor: c.valor,
  }));
}

const mismoCronograma = (a: CuotaAceptada[], b: CuotaAceptada[]) =>
  a.length === b.length &&
  a.every(
    (c, i) =>
      c.concepto === b[i]!.concepto &&
      c.fecha === b[i]!.fecha &&
      c.valor === b[i]!.valor
  );

export type AceptacionPlan = typeof academyPlanAceptaciones.$inferSelect;

export async function ultimaAceptacion(
  academyId: number,
  userId: string
): Promise<AceptacionPlan | null> {
  const [fila] = await db
    .select()
    .from(academyPlanAceptaciones)
    .where(
      and(
        eq(academyPlanAceptaciones.academyId, academyId),
        eq(academyPlanAceptaciones.userId, userId)
      )
    )
    .orderBy(desc(academyPlanAceptaciones.createdAt))
    .limit(1)
    // SQL pendiente: aún no hay aceptaciones.
    .catch(() => []);
  return fila ?? null;
}

export interface EstadoAceptacion {
  cronograma: CuotaAceptada[];
  valorTotal: number;
  ultima: {
    id: number;
    createdAt: string;
    aceptadoPor: 'estudiante' | 'acudiente';
    nombre: string;
  } | null;
  // Hay plan y no se ha aceptado (o cambió desde la última aceptación).
  pendiente: boolean;
  // La última aceptación es de un cronograma que ya no es el vigente.
  cambio: boolean;
  acudiente: string | null;
}

export async function estadoAceptacion(
  academyId: number,
  userId: string,
  cartera?: Awaited<ReturnType<typeof carteraEstudiante>>
): Promise<EstadoAceptacion> {
  const [datos, ultima] = await Promise.all([
    cartera ?? carteraEstudiante(academyId, userId),
    ultimaAceptacion(academyId, userId),
  ]);
  const cronograma = cronogramaDe(datos);
  const vigente = !!ultima && mismoCronograma(ultima.cronograma, cronograma);
  return {
    cronograma,
    valorTotal: datos.valorNeto,
    ultima: ultima && {
      id: ultima.id,
      createdAt: ultima.createdAt.toISOString(),
      aceptadoPor: ultima.aceptadoPor,
      nombre: ultima.nombre,
    },
    pendiente: cronograma.length > 0 && !vigente,
    cambio: !!ultima && !vigente,
    acudiente: datos.estudiante.acudiente,
  };
}

export async function aceptarPlan(
  academyId: number,
  nombreAcademia: string,
  userId: string,
  entrada: {
    aceptadoPor: unknown;
    nombre: unknown;
    documento: unknown;
    ip: string | null;
    userAgent: string | null;
  }
) {
  const aceptadoPor =
    entrada.aceptadoPor === 'acudiente' ? 'acudiente' : 'estudiante';
  const nombre =
    typeof entrada.nombre === 'string' ? entrada.nombre.trim() : '';
  if (nombre.length < 3) {
    throw new ErrorAcademia('Escribe el nombre completo de quien acepta.');
  }
  const documento =
    typeof entrada.documento === 'string' && entrada.documento.trim()
      ? entrada.documento.trim().slice(0, 40)
      : null;
  if (aceptadoPor === 'acudiente' && !documento) {
    throw new ErrorAcademia('Escribe el documento del acudiente.');
  }

  // El cronograma se recalcula aquí: nunca se toma el que manda el navegador.
  const cartera = await carteraEstudiante(academyId, userId);
  const cronograma = cronogramaDe(cartera);
  if (cronograma.length === 0) {
    throw new ErrorAcademia('Todavía no tienes un plan de pago registrado.');
  }
  if (cronograma.some((c) => !c.fecha)) {
    throw new ErrorAcademia(
      'Tu plan aún no tiene fechas de vencimiento. Comunícate con la academia.'
    );
  }

  const [fila] = await db
    .insert(academyPlanAceptaciones)
    .values({
      academyId,
      userId,
      aceptadoPor,
      nombre: nombre.slice(0, 200),
      documento,
      version: VERSION_TERMINOS_PLAN,
      terminos: terminosPlan(
        nombreAcademia,
        cartera.valorNeto,
        cronograma.length
      ),
      cronograma,
      valorTotal: cartera.valorNeto,
      ip: entrada.ip?.slice(0, 100) ?? null,
      userAgent: entrada.userAgent?.slice(0, 300) ?? null,
    })
    .returning({ id: academyPlanAceptaciones.id });
  return fila!.id;
}
