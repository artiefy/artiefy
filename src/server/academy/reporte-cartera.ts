import { and, eq, ne } from 'drizzle-orm';

import {
  calcularCartera,
  type EstadoMora,
  estadoMoraPorDias,
  hoyBogota,
} from '~/lib/academy/cartera-calculo';
import { montoDescuento } from '~/lib/academy/descuentos';
import { db } from '~/server/db';
import {
  academyEstudianteDatos,
  academyPagos,
  academyUsers,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { acuerdosAceptados } from './acuerdos';
import { configuracionMora } from './configuracion';
import { descuentosAprobados } from './descuentos';

import 'server-only';

// Reporte de cartera de una academia (requisitos 8.1 y 8.2): una fila por
// estudiante con plan de pagos (valor del programa > 0) con lo pagado, saldo,
// vencido, días de mora, estado y el contacto del responsable de pago.

export interface FilaReporteCartera {
  userId: string;
  nombre: string;
  email: string;
  telefono: string;
  documento: string;
  programa: string;
  responsable: string;
  contactoResponsable: string;
  // Correo para cobros: el del acudiente si tiene uno válido, si no el del
  // estudiante.
  emailResponsable: string;
  valorPrograma: number;
  pagado: number;
  saldo: number;
  vencido: number;
  diasMora: number;
  estado: EstadoMora;
  proximoVencimiento: string | null;
  prorrogaHasta: string | null;
  activo: boolean;
  // Vencimiento y valor de cada cuota (para el recaudo esperado del mes).
  cuotas: { programada: string; valor: number }[];
  // Saldo de cada cuota después de aplicar los abonos (mismo orden).
  saldosCuotas: number[];
}

const FECHA_RE = /^\d{4}-\d{2}-\d{2}/;

function leerProgramadas(v: unknown): Record<string, string> {
  let crudo = v;
  if (typeof crudo === 'string') {
    try {
      crudo = JSON.parse(crudo);
    } catch {
      return {};
    }
  }
  const salida: Record<string, string> = {};
  if (crudo && typeof crudo === 'object') {
    for (const [k, f] of Object.entries(crudo as Record<string, unknown>)) {
      if (typeof f === 'string' && FECHA_RE.test(f)) salida[k] = f;
    }
  }
  return salida;
}

export async function reporteCartera(
  academyId: number
): Promise<FilaReporteCartera[]> {
  const [estudiantes, pagos, config, descuentos, acuerdos] = await Promise.all([
    withRetry(() =>
      db
        .select({
          userId: academyUsers.userId,
          name: academyUsers.name,
          email: academyUsers.email,
          activo: academyUsers.activo,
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
            eq(academyUsers.role, 'estudiante')
          )
        )
    ),
    withRetry(() =>
      db
        .select({
          userId: academyPagos.userId,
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
            ne(academyPagos.estado, 'anulado')
          )
        )
    ),
    configuracionMora(academyId),
    descuentosAprobados(academyId),
    acuerdosAceptados(academyId),
  ]);

  const hoy = hoyBogota();
  const filas: FilaReporteCartera[] = [];
  for (const e of estudiantes) {
    const datos = (e.datos ?? {}) as Record<string, unknown>;
    const dato = (k: string) =>
      typeof datos[k] === 'string' ? (datos[k] as string).trim() : '';
    const valorBase = Number(dato('valor_programa')) || 0;
    if (!valorBase) continue;
    // Valor del plan menos descuentos y becas aprobados (4.4).
    const valorPrograma =
      valorBase - montoDescuento(valorBase, descuentos.get(e.userId) ?? []);

    const r = calcularCartera(
      {
        valorPrograma,
        numeroCuotas: Number(dato('numero_cuotas')) || 12,
        fechaInicio: dato('fecha_inicio') || null,
        programadas: leerProgramadas(datos.cuotas_programadas),
        pagos: pagos.filter((p) => p.userId === e.userId),
        // Retiro (4.9): las cuotas posteriores no cuentan en la cartera.
        fechaRetiro: dato('retiro_fecha') || null,
        plan: {
          cuotaInicial: Number(dato('cuota_inicial')) || 0,
          periodicidad:
            dato('periodicidad') === 'quincenal' ? 'quincenal' : 'mensual',
          diaVencimiento: Number(dato('dia_vencimiento')) || null,
        },
        // Acuerdo de pago aceptado (4.8).
        acuerdo: acuerdos.get(e.userId) ?? null,
      },
      hoy
    );
    const prorroga = FECHA_RE.test(dato('prorroga_hasta'))
      ? dato('prorroga_hasta').slice(0, 10)
      : null;
    const conProrroga = !!prorroga && prorroga >= hoy;
    const tieneAcudiente = !!dato('acudiente_nombre');

    filas.push({
      userId: e.userId,
      nombre: e.name ?? e.email,
      email: e.email,
      telefono: dato('telefono'),
      documento: dato('numero_documento'),
      programa: dato('programa_texto'),
      responsable: tieneAcudiente ? dato('acudiente_nombre') : 'El estudiante',
      contactoResponsable: tieneAcudiente
        ? [dato('acudiente_contacto'), dato('acudiente_email')]
            .filter(Boolean)
            .join(' · ')
        : [dato('telefono'), e.email].filter(Boolean).join(' · '),
      emailResponsable:
        tieneAcudiente &&
        /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dato('acudiente_email'))
          ? dato('acudiente_email')
          : e.email,
      valorPrograma,
      pagado: r.pagado,
      saldo: r.saldo,
      vencido: r.vencido,
      diasMora: r.diasMora,
      estado: conProrroga ? 'al_dia' : estadoMoraPorDias(r.diasMora, config),
      proximoVencimiento: r.proxima?.programada || null,
      prorrogaHasta: conProrroga ? prorroga : null,
      activo: e.activo,
      cuotas: r.cuotas.map((c) => ({
        programada: c.programada,
        valor: c.valor,
      })),
      saldosCuotas: r.cuotas.map((c) => c.saldo),
    });
  }
  return filas.sort((a, b) => b.diasMora - a.diasMora || b.vencido - a.vencido);
}
