import { and, asc, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  ACADEMY_CONCEPTO_TIPOS,
  academyConceptosCobro,
  academyProgramas,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Catálogo de conceptos de cobro (requisito 4.1): valor por programa y
// periodo, con su tratamiento de IVA (los servicios educativos de
// instituciones reconocidas están excluidos; otros conceptos, como
// materiales, pueden estar gravados). El valor de un plan ya asignado vive
// en el plan del estudiante: crear o cambiar el concepto de un periodo
// nuevo no altera los planes de periodos anteriores.

export async function listarConceptos(academyId: number) {
  return db
    .select({
      id: academyConceptosCobro.id,
      tipo: academyConceptosCobro.tipo,
      nombre: academyConceptosCobro.nombre,
      programaId: academyConceptosCobro.programaId,
      programa: academyProgramas.title,
      periodo: academyConceptosCobro.periodo,
      valor: academyConceptosCobro.valor,
      iva: academyConceptosCobro.iva,
      ivaPorcentaje: academyConceptosCobro.ivaPorcentaje,
    })
    .from(academyConceptosCobro)
    .leftJoin(
      academyProgramas,
      eq(academyProgramas.id, academyConceptosCobro.programaId)
    )
    .where(eq(academyConceptosCobro.academyId, academyId))
    .orderBy(
      asc(academyConceptosCobro.periodo),
      asc(academyConceptosCobro.tipo)
    );
}

export async function guardarConcepto(
  academyId: number,
  id: number | null,
  body: Record<string, unknown>
) {
  const tipo = ACADEMY_CONCEPTO_TIPOS.find((t) => t === body.tipo);
  if (!tipo) throw new ErrorAcademia('Elige el tipo de concepto.');
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!nombre) throw new ErrorAcademia('Escribe el nombre del concepto.');
  const valor = Number(String(body.valor ?? '').replace(/\D/g, ''));
  if (!Number.isInteger(valor) || valor < 0) {
    throw new ErrorAcademia('Escribe el valor.');
  }
  const programaId = Number(body.programaId) || null;
  if (programaId) {
    const [p] = await db
      .select({ id: academyProgramas.id })
      .from(academyProgramas)
      .where(
        and(
          eq(academyProgramas.id, programaId),
          eq(academyProgramas.academyId, academyId)
        )
      )
      .limit(1);
    if (!p) throw new ErrorAcademia('El programa no es de esta academia.');
  }
  const periodo =
    typeof body.periodo === 'string' && body.periodo.trim()
      ? body.periodo.trim().slice(0, 40)
      : null;
  const iva =
    body.iva === 'gravado' || body.iva === 'exento' ? body.iva : 'excluido';
  const ivaPorcentaje =
    iva === 'gravado' ? Number(body.ivaPorcentaje ?? 19) : 0;
  if (
    !Number.isInteger(ivaPorcentaje) ||
    ivaPorcentaje < 0 ||
    ivaPorcentaje > 100
  ) {
    throw new ErrorAcademia('El % de IVA no es válido.');
  }
  const datos = {
    tipo,
    nombre: nombre.slice(0, 120),
    programaId,
    periodo,
    valor,
    iva,
    ivaPorcentaje,
  } as const;
  if (id) {
    await db
      .update(academyConceptosCobro)
      .set(datos)
      .where(
        and(
          eq(academyConceptosCobro.id, id),
          eq(academyConceptosCobro.academyId, academyId)
        )
      );
  } else {
    await db.insert(academyConceptosCobro).values({ academyId, ...datos });
  }
  await registrarLog(
    academyId,
    'Concepto de cobro guardado',
    `${datos.nombre}${periodo ? ` (${periodo})` : ''}: $${valor}`
  );
}

export async function eliminarConcepto(academyId: number, id: number) {
  await db
    .delete(academyConceptosCobro)
    .where(
      and(
        eq(academyConceptosCobro.id, id),
        eq(academyConceptosCobro.academyId, academyId)
      )
    );
}
