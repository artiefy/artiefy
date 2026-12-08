import { and, asc, desc, eq, inArray, ne, sql } from 'drizzle-orm';

import { env } from '~/env';
import { db } from '~/server/db';
import {
  academyEstudianteDatos,
  academyPagos,
  academyPagoVerificacion,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { acuerdosDe } from './acuerdos';
import { valorNeto } from './descuentos';
import { recordatoriosDe } from './recordatorios';

import 'server-only';

// Cartera de un estudiante de la academia, igual que la cartera de Builders
// en Artiefy: valor del programa y número de cuotas (en sus datos de la lista
// de estudiantes), fecha programada de cada cuota (datos.cuotas_programadas)
// y sus pagos (academy_pagos, uno vigente por concepto) con comprobante y
// verificación.

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

const urlS3 = (key: string | null | undefined) =>
  key ? `${env.NEXT_PUBLIC_AWS_S3_URL.replace(/\/+$/, '')}/${key}` : null;

async function cuentaEstudiante(academyId: number, userId: string) {
  const [cuenta] = await db
    .select({
      name: academyUsers.name,
      email: academyUsers.email,
      datos: academyEstudianteDatos.datos,
    })
    .from(academyUsers)
    .leftJoin(
      academyEstudianteDatos,
      and(
        eq(academyEstudianteDatos.userId, academyUsers.userId),
        eq(academyEstudianteDatos.academyId, academyId)
      )
    )
    .where(
      and(
        eq(academyUsers.academyId, academyId),
        eq(academyUsers.userId, userId)
      )
    )
    .limit(1);
  if (!cuenta) throw new ErrorAcademia('Estudiante no encontrado', 404);
  return cuenta;
}

// datos.cuotas_programadas: JSON en texto { "Cuota 1": "2026-01-05", … }
// (los datos del estudiante son todos texto).
const programadasDe = (datos: Record<string, unknown>) => {
  let crudo: unknown = datos.cuotas_programadas;
  if (typeof crudo === 'string') {
    try {
      crudo = JSON.parse(crudo);
    } catch {
      crudo = null;
    }
  }
  const salida: Record<string, string> = {};
  if (crudo && typeof crudo === 'object') {
    for (const [k, v] of Object.entries(crudo as Record<string, unknown>)) {
      if (typeof v === 'string' && FECHA_RE.test(v)) salida[k] = v;
    }
  }
  return salida;
};

export async function carteraEstudiante(academyId: number, userId: string) {
  const [cuenta, recordatorios] = await Promise.all([
    cuentaEstudiante(academyId, userId),
    recordatoriosDe(academyId, userId),
  ]);

  const pagos = await db
    .select({
      id: academyPagos.id,
      concepto: academyPagos.concepto,
      monto: academyPagos.monto,
      fecha: academyPagos.fecha,
      metodo: academyPagos.metodo,
      estado: academyPagos.estado,
      comprobanteKey: academyPagoVerificacion.comprobanteKey,
      comprobanteNombre: academyPagoVerificacion.comprobanteNombre,
      verificado: academyPagoVerificacion.verificado,
    })
    .from(academyPagos)
    .leftJoin(
      academyPagoVerificacion,
      eq(academyPagoVerificacion.pagoId, academyPagos.id)
    )
    .where(
      and(
        eq(academyPagos.academyId, academyId),
        eq(academyPagos.userId, userId),
        ne(academyPagos.estado, 'anulado')
      )
    )
    .orderBy(asc(academyPagos.fecha), asc(academyPagos.id))
    .catch(() =>
      // Sin la tabla de verificación (SQL pendiente) se muestran igual.
      db
        .select({
          id: academyPagos.id,
          concepto: academyPagos.concepto,
          monto: academyPagos.monto,
          fecha: academyPagos.fecha,
          metodo: academyPagos.metodo,
          estado: academyPagos.estado,
        })
        .from(academyPagos)
        .where(
          and(
            eq(academyPagos.academyId, academyId),
            eq(academyPagos.userId, userId),
            ne(academyPagos.estado, 'anulado')
          )
        )
        .orderBy(asc(academyPagos.fecha), asc(academyPagos.id))
        .then((filas) =>
          filas.map((f) => ({
            ...f,
            comprobanteKey: null,
            comprobanteNombre: null,
            verificado: null,
          }))
        )
        .catch(() => [])
    );

  const datos = (cuenta.datos ?? {}) as Record<string, unknown>;
  const dato = (k: string) =>
    typeof datos[k] === 'string' ? (datos[k] as string) : null;
  const valorPrograma = Number(dato('valor_programa') ?? 0) || 0;
  // Descuentos y becas aprobados (4.4): las cuotas se calculan sobre el neto.
  const [neto, acuerdos] = await Promise.all([
    valorNeto(academyId, userId, valorPrograma),
    acuerdosDe(academyId, userId),
  ]);
  const acuerdo = (a: (typeof acuerdos)['aceptado']) =>
    a && {
      id: a.id,
      originales: a.originales,
      cuotas: a.cuotas,
      saldo: a.saldo,
      createdAt: a.createdAt.toISOString(),
      aceptadoAt: a.aceptadoAt?.toISOString() ?? null,
      aceptadoNombre: a.aceptadoNombre,
    };
  return {
    // Acuerdo de pago (4.8): el aceptado cuenta en la cartera; el propuesto
    // espera la aceptación del estudiante.
    acuerdo: acuerdo(acuerdos.aceptado),
    acuerdoPropuesto: acuerdo(acuerdos.propuesto),
    estudiante: {
      userId,
      nombre: cuenta.name ?? cuenta.email,
      email: cuenta.email,
      documento: dato('numero_documento'),
      telefono: dato('telefono'),
      direccion: dato('direccion'),
      ciudad: dato('ciudad'),
      programa: dato('programa_texto'),
      fechaInicio: dato('fecha_inicio'),
      estado: dato('estado'),
      cartera: dato('cartera'),
      // Menor de edad (7.2): quién puede aceptar por él.
      acudiente: dato('acudiente_nombre'),
    },
    valorPrograma,
    // Plan de pago (4.2): cuota inicial, periodicidad y día de vencimiento.
    plan: {
      cuotaInicial: Number(dato('cuota_inicial') ?? 0) || 0,
      periodicidad:
        dato('periodicidad') === 'quincenal'
          ? ('quincenal' as const)
          : ('mensual' as const),
      diaVencimiento: Number(dato('dia_vencimiento') ?? 0) || null,
    },
    descuento: neto.descuento,
    valorNeto: neto.valorNeto,
    numeroCuotas: Number(dato('numero_cuotas') ?? 12) || 12,
    programadas: programadasDe(datos),
    // Retiro (4.9): las cuotas posteriores a la fecha se anulan.
    retiro:
      dato('retiro_fecha') && FECHA_RE.test(dato('retiro_fecha')!)
        ? {
            fecha: dato('retiro_fecha')!.slice(0, 10),
            motivo: dato('retiro_motivo') ?? '',
            estadoAnterior: dato('retiro_estado_anterior'),
          }
        : null,
    // Prórroga de Finanzas (5.8): al día hasta esa fecha.
    prorrogaHasta:
      dato('prorroga_hasta') && FECHA_RE.test(dato('prorroga_hasta')!)
        ? dato('prorroga_hasta')!.slice(0, 10)
        : null,
    recordatorios: recordatorios.map((r) => ({
      ...r,
      createdAt: r.createdAt.toISOString(),
    })),
    pagos: pagos.map((p) => ({
      id: p.id,
      concepto: p.concepto,
      monto: p.monto,
      fecha: p.fecha,
      metodo: p.metodo,
      estado: p.estado,
      comprobanteUrl: urlS3(p.comprobanteKey),
      comprobanteNombre: p.comprobanteNombre,
      verificado: p.verificado ?? false,
    })),
  };
}

export type CarteraEstudiante = Awaited<ReturnType<typeof carteraEstudiante>>;

export interface CuotaEditada {
  concepto: string;
  programada: string | null;
  fechaReal: string | null;
  metodo: string | null;
  valor: number | null;
}

/**
 * Guarda las filas cambiadas de la cartera ("Guardar cambios"): la fecha
 * programada de cada una y su pago (fecha real, método y valor). Valida todo
 * antes de escribir: si una fila está mal no se guarda ninguna.
 * Devuelve los ids de pago por concepto (para subir comprobantes).
 */
export async function guardarCuotas(
  academyId: number,
  userId: string,
  actor: string,
  crudas: unknown
): Promise<Record<string, number | null>> {
  const cuenta = await cuentaEstudiante(academyId, userId);
  if (!Array.isArray(crudas) || crudas.length === 0) {
    throw new ErrorAcademia('No hay cambios para guardar.');
  }
  if (crudas.length > 60) throw new ErrorAcademia('Demasiadas filas.');

  const cuotas: CuotaEditada[] = crudas.map((c) => {
    const o = (c && typeof c === 'object' ? c : {}) as Record<string, unknown>;
    const concepto =
      typeof o.concepto === 'string' ? o.concepto.trim().slice(0, 80) : '';
    if (!concepto) throw new ErrorAcademia('Fila sin concepto.');
    const fecha = (v: unknown, que: string) => {
      if (v == null || v === '') return null;
      if (typeof v !== 'string' || !FECHA_RE.test(v)) {
        throw new ErrorAcademia(`${concepto}: ${que} inválida.`);
      }
      return v;
    };
    let valor: number | null = null;
    if (o.valor != null && o.valor !== '') {
      valor = Math.round(Number(o.valor));
      if (!Number.isFinite(valor) || valor < 0 || valor > 1_000_000_000) {
        throw new ErrorAcademia(`${concepto}: valor inválido.`);
      }
      if (valor === 0) valor = null;
    }
    const cuota: CuotaEditada = {
      concepto,
      programada: fecha(o.programada, 'fecha programada'),
      fechaReal: fecha(o.fechaReal, 'fecha real de pago'),
      metodo:
        typeof o.metodo === 'string' && o.metodo.trim()
          ? o.metodo.trim().slice(0, 60)
          : null,
      valor,
    };
    if (cuota.valor != null && !cuota.fechaReal) {
      throw new ErrorAcademia(
        `${concepto}: escribe la fecha real de pago del valor.`
      );
    }
    if (cuota.fechaReal && cuota.valor == null) {
      throw new ErrorAcademia(`${concepto}: falta el valor pagado.`);
    }
    return cuota;
  });

  const conceptos = cuotas.map((c) => c.concepto.toUpperCase());
  const vigentes = await db
    .select({
      id: academyPagos.id,
      concepto: academyPagos.concepto,
      comprobanteKey: academyPagoVerificacion.comprobanteKey,
    })
    .from(academyPagos)
    .leftJoin(
      academyPagoVerificacion,
      eq(academyPagoVerificacion.pagoId, academyPagos.id)
    )
    .where(
      and(
        eq(academyPagos.academyId, academyId),
        eq(academyPagos.userId, userId),
        ne(academyPagos.estado, 'anulado'),
        inArray(sql`upper(${academyPagos.concepto})`, conceptos)
      )
    )
    .orderBy(desc(academyPagos.id));
  const vigenteDe = (concepto: string) =>
    vigentes.find((v) => v.concepto.toUpperCase() === concepto.toUpperCase());

  for (const c of cuotas) {
    const actual = vigenteDe(c.concepto);
    if (c.valor == null && actual?.comprobanteKey) {
      throw new ErrorAcademia(
        `${c.concepto} tiene comprobante subido: para quitar el pago anúlalo en Finanzas.`
      );
    }
  }

  // Fechas programadas (todas en un solo cambio del JSON).
  const datos = (cuenta.datos ?? {}) as Record<string, unknown>;
  const programadas = programadasDe(datos);
  for (const c of cuotas) {
    if (c.programada) programadas[c.concepto] = c.programada;
    else delete programadas[c.concepto];
  }
  const parche = { cuotas_programadas: JSON.stringify(programadas) };
  await db
    .insert(academyEstudianteDatos)
    .values({ academyId, userId, datos: parche })
    .onConflictDoUpdate({
      target: [academyEstudianteDatos.academyId, academyEstudianteDatos.userId],
      set: {
        datos: sql`${academyEstudianteDatos.datos} || ${JSON.stringify(parche)}::jsonb`,
        updatedAt: new Date(),
      },
    });

  const ids: Record<string, number | null> = {};
  for (const c of cuotas) {
    const actual = vigenteDe(c.concepto);
    if (c.valor == null) {
      // Sin valor: el pago que hubiera queda anulado (no se borra).
      if (actual) {
        await db
          .update(academyPagos)
          .set({ estado: 'anulado' })
          .where(eq(academyPagos.id, actual.id));
      }
      ids[c.concepto] = null;
      continue;
    }
    const valores = {
      monto: c.valor,
      fecha: c.fechaReal!,
      metodo: c.metodo,
      estado: 'pagado' as const,
    };
    if (actual) {
      await db
        .update(academyPagos)
        .set(valores)
        .where(eq(academyPagos.id, actual.id));
      ids[c.concepto] = actual.id;
    } else {
      const [nuevo] = await db
        .insert(academyPagos)
        .values({
          academyId,
          userId,
          concepto: c.concepto,
          createdBy: actor,
          ...valores,
        })
        .returning({ id: academyPagos.id });
      ids[c.concepto] = nuevo!.id;
    }
  }
  return ids;
}
