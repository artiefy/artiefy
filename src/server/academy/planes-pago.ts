import { and, asc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyDescuentos, academyPlanesPago } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { guardarDato } from './estudiantes';
import { registrarLog } from './logs';

import 'server-only';

// Plantillas de plan de pago (requisito 4.2): contado o N cuotas, cuota
// inicial, periodicidad (mensual o quincenal), día de vencimiento y
// descuento por pago de contado. Al aplicar una a un estudiante se copian
// sus valores a su plan; el descuento de contado queda pendiente de
// aprobación de Finanzas, como cualquier descuento (4.4).

export type PlanPago = typeof academyPlanesPago.$inferSelect;

export async function listarPlanes(academyId: number) {
  return db
    .select()
    .from(academyPlanesPago)
    .where(eq(academyPlanesPago.academyId, academyId))
    .orderBy(asc(academyPlanesPago.nombre));
}

function validar(body: Record<string, unknown>) {
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!nombre) throw new ErrorAcademia('Escribe el nombre del plan.');
  const tipo: 'contado' | 'cuotas' =
    body.tipo === 'contado' ? 'contado' : 'cuotas';
  const numeroCuotas = tipo === 'contado' ? 1 : Number(body.numeroCuotas);
  if (
    !Number.isInteger(numeroCuotas) ||
    numeroCuotas < 1 ||
    numeroCuotas > 36
  ) {
    throw new ErrorAcademia('El número de cuotas va de 1 a 36.');
  }
  const cuotaInicial = tipo === 'contado' ? 0 : Number(body.cuotaInicial ?? 0);
  if (!Number.isInteger(cuotaInicial) || cuotaInicial < 0) {
    throw new ErrorAcademia('La cuota inicial no es válida.');
  }
  if (cuotaInicial > 0 && numeroCuotas < 2) {
    throw new ErrorAcademia(
      'Con cuota inicial, el plan debe tener al menos 2 cuotas (la inicial y otra).'
    );
  }
  const periodicidad: 'mensual' | 'quincenal' =
    body.periodicidad === 'quincenal' ? 'quincenal' : 'mensual';
  const dia =
    body.diaVencimiento == null || body.diaVencimiento === ''
      ? null
      : Number(body.diaVencimiento);
  if (dia !== null && (!Number.isInteger(dia) || dia < 1 || dia > 28)) {
    throw new ErrorAcademia('El día de vencimiento va de 1 a 28.');
  }
  const descuentoContado =
    tipo === 'contado' ? Number(body.descuentoContado ?? 0) : 0;
  if (
    !Number.isInteger(descuentoContado) ||
    descuentoContado < 0 ||
    descuentoContado > 100
  ) {
    throw new ErrorAcademia('El descuento de contado va de 0 a 100 %.');
  }
  return {
    nombre: nombre.slice(0, 120),
    tipo,
    numeroCuotas,
    cuotaInicial,
    periodicidad,
    diaVencimiento: periodicidad === 'mensual' ? dia : null,
    descuentoContado,
  };
}

export async function guardarPlan(
  academyId: number,
  id: number | null,
  body: Record<string, unknown>
) {
  const datos = validar(body);
  try {
    if (id) {
      await db
        .update(academyPlanesPago)
        .set(datos)
        .where(
          and(
            eq(academyPlanesPago.id, id),
            eq(academyPlanesPago.academyId, academyId)
          )
        );
    } else {
      await db.insert(academyPlanesPago).values({ academyId, ...datos });
    }
  } catch (error) {
    if (
      String((error as { cause?: { code?: string } })?.cause?.code) === '23505'
    ) {
      throw new ErrorAcademia('Ya hay un plan con ese nombre.', 409);
    }
    throw error;
  }
  await registrarLog(academyId, 'Plan de pago guardado', datos.nombre);
}

export async function eliminarPlan(academyId: number, id: number) {
  await db
    .delete(academyPlanesPago)
    .where(
      and(
        eq(academyPlanesPago.id, id),
        eq(academyPlanesPago.academyId, academyId)
      )
    );
}

/** Copia la plantilla al plan del estudiante (y el descuento de contado). */
export async function aplicarPlan(
  academyId: number,
  userId: string,
  planId: number,
  actor: string
) {
  const [plan] = await db
    .select()
    .from(academyPlanesPago)
    .where(
      and(
        eq(academyPlanesPago.id, planId),
        eq(academyPlanesPago.academyId, academyId)
      )
    )
    .limit(1);
  if (!plan) throw new ErrorAcademia('Plan no encontrado', 404);
  const datos: [string, string][] = [
    ['numero_cuotas', String(plan.numeroCuotas)],
    ['cuota_inicial', plan.cuotaInicial ? String(plan.cuotaInicial) : ''],
    ['periodicidad', plan.periodicidad],
    ['dia_vencimiento', plan.diaVencimiento ? String(plan.diaVencimiento) : ''],
    ['plan_pago', plan.nombre],
  ];
  for (const [campo, valor] of datos) {
    await guardarDato(academyId, [userId], campo, valor);
  }
  if (plan.tipo === 'contado' && plan.descuentoContado > 0) {
    await db.insert(academyDescuentos).values({
      academyId,
      userId,
      alcance: 'estudiante',
      tipo: 'porcentaje',
      valor: plan.descuentoContado,
      motivo: `Descuento por pago de contado (plan «${plan.nombre}»)`,
      creadoPor: actor,
    });
  }
  await registrarLog(
    academyId,
    'Plan de pago aplicado',
    `${userId}: ${plan.nombre}`
  );
  return plan;
}
