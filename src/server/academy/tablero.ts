import { and, eq, gte, lt, ne } from 'drizzle-orm';

import { hoyBogota, sumarMeses } from '~/lib/academy/cartera-calculo';
import { db } from '~/server/db';
import {
  academyEnrollments,
  academyPagos,
  academyProgramaCursos,
  academyProgramas,
  academyUsers,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { reporteCartera } from './reporte-cartera';

import 'server-only';

// Tablero del super-admin de una academia (requisito 8.1): estudiantes
// activos, matrículas por programa, recaudo del mes frente a lo esperado y
// cartera vencida por edades. El total de cartera sale del mismo cálculo que
// el reporte de cartera y los estados de cuenta, así que siempre coinciden.

export interface TableroAcademia {
  estudiantesActivos: number;
  matriculasPorPrograma: { programa: string; estudiantes: number }[];
  mes: string;
  recaudoMes: number;
  esperadoMes: number;
  carteraVencida: number;
  porEdades: { rango: string; total: number; estudiantes: number }[];
}

const EDADES = [
  { rango: '1–30 días', desde: 1, hasta: 30 },
  { rango: '31–60 días', desde: 31, hasta: 60 },
  { rango: '61–90 días', desde: 61, hasta: 90 },
  { rango: 'Más de 90', desde: 91, hasta: Infinity },
];

export async function tableroAcademia(
  academyId: number
): Promise<TableroAcademia> {
  const hoy = hoyBogota();
  const inicioMes = `${hoy.slice(0, 7)}-01`;
  const inicioSiguiente = sumarMeses(inicioMes, 1);

  const [activos, matriculas, pagosMes, cartera] = await Promise.all([
    withRetry(() =>
      db
        .select({ userId: academyUsers.userId })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academyId),
            eq(academyUsers.role, 'estudiante'),
            eq(academyUsers.activo, true)
          )
        )
    ),
    withRetry(() =>
      db
        .select({
          programa: academyProgramas.title,
          userId: academyEnrollments.userId,
        })
        .from(academyEnrollments)
        .innerJoin(
          academyProgramaCursos,
          eq(academyProgramaCursos.courseId, academyEnrollments.courseId)
        )
        .innerJoin(
          academyProgramas,
          eq(academyProgramas.id, academyProgramaCursos.programaId)
        )
        .where(eq(academyEnrollments.academyId, academyId))
    ).catch(() => []),
    withRetry(() =>
      db
        .select({ monto: academyPagos.monto })
        .from(academyPagos)
        .where(
          and(
            eq(academyPagos.academyId, academyId),
            ne(academyPagos.estado, 'anulado'),
            eq(academyPagos.estado, 'pagado'),
            gte(academyPagos.fecha, inicioMes),
            lt(academyPagos.fecha, inicioSiguiente)
          )
        )
    ).catch(() => []),
    reporteCartera(academyId).catch(() => []),
  ]);

  const porPrograma = new Map<string, Set<string>>();
  for (const m of matriculas) {
    const set = porPrograma.get(m.programa) ?? new Set<string>();
    set.add(m.userId);
    porPrograma.set(m.programa, set);
  }

  // Esperado del mes: valor de las cuotas que vencen este mes.
  const esperadoMes = cartera.reduce(
    (t, f) =>
      t +
      f.cuotas
        .filter(
          (c) => c.programada >= inicioMes && c.programada < inicioSiguiente
        )
        .reduce((s, c) => s + c.valor, 0),
    0
  );

  return {
    estudiantesActivos: activos.length,
    matriculasPorPrograma: [...porPrograma.entries()]
      .map(([programa, s]) => ({ programa, estudiantes: s.size }))
      .sort((a, b) => b.estudiantes - a.estudiantes),
    mes: inicioMes,
    recaudoMes: pagosMes.reduce((t, p) => t + p.monto, 0),
    esperadoMes,
    carteraVencida: cartera.reduce((t, f) => t + f.vencido, 0),
    porEdades: EDADES.map((e) => {
      const filas = cartera.filter(
        (f) => f.diasMora >= e.desde && f.diasMora <= e.hasta
      );
      return {
        rango: e.rango,
        total: filas.reduce((t, f) => t + f.vencido, 0),
        estudiantes: filas.length,
      };
    }),
  };
}
