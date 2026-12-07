import { and, eq, inArray } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyActivities,
  academyActivityGrades,
  academyCourses,
  academyEnrollments,
  academyEstudianteDatos,
  academyGrupoAsistencia,
  academyGrupoEstudiantes,
  academyGrupos,
  academyGrupoSesiones,
  academyLessons,
  academyUsers,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { obtenerConfiguracion, type Periodo } from './configuracion';

import 'server-only';

// Reportes académicos de una academia (requisito 8.3): asistencia y
// rendimiento por curso y por educador, deserción por periodo y, en una sola
// vista, los estudiantes en riesgo (asistencia bajo el mínimo configurado o
// nota final bajo la nota mínima). La nota final de un curso se pondera por
// el porcentaje de cada actividad, igual que en el historial (3.10).

export interface CursoEnRiesgo {
  curso: string;
  nota: number;
}

export interface FilaRiesgo {
  userId: string;
  nombre: string;
  email: string;
  acudiente: string;
  activo: boolean;
  cursos: number;
  asistencia: number | null;
  ausencias: number;
  // Por curso, solo con al menos SESIONES_MINIMAS marcadas.
  asistenciaCursos: {
    courseId: number;
    curso: string;
    porcentaje: number;
  }[];
  acudienteEmail: string;
  notaPromedio: number | null;
  bajoNota: CursoEnRiesgo[];
  motivos: ('asistencia' | 'notas')[];
}

export interface FilaCurso {
  id: number;
  titulo: string;
  educador: string;
  inscritos: number;
  completados: number;
  notaPromedio: number | null;
  aprobados: number;
  reprobados: number;
  asistencia: number | null;
}

export interface FilaEducador {
  educador: string;
  cursos: number;
  estudiantes: number;
  notaPromedio: number | null;
  asistencia: number | null;
}

export interface FilaDesercion {
  periodo: string;
  matriculados: number;
  retirados: number;
  porcentaje: number;
}

export interface ReporteAcademico {
  notaMinima: number;
  asistenciaMinima: number;
  estudiantes: FilaRiesgo[];
  cursos: FilaCurso[];
  educadores: FilaEducador[];
  desercion: FilaDesercion[];
}

// Sesiones marcadas mínimas para juzgar la asistencia de un curso: con una
// sola falta en la primera clase nadie debería quedar "en riesgo".
export const SESIONES_MINIMAS = 3;

const opcional = <T>(p: Promise<T[]>): Promise<T[]> => p.catch(() => []);
const redondear = (n: number) => Math.round(n * 100) / 100;
const promedio = (xs: number[]) =>
  xs.length ? redondear(xs.reduce((a, b) => a + b, 0) / xs.length) : null;

/** % de asistencia: presentes y tardes sobre las sesiones marcadas, sin
 * contar excusas ni sesiones sin marcar. */
export function porcentajeAsistencia(estados: string[]): number | null {
  const presentes = estados.filter(
    (e) => e === 'presente' || e === 'tarde'
  ).length;
  const base = presentes + estados.filter((e) => e === 'ausente').length;
  return base ? Math.round((presentes / base) * 100) : null;
}

/** Nota final ponderada de un curso (null sin notas). */
export function notaFinal(
  notas: { nota: number; porcentaje: number | null }[]
): number | null {
  if (!notas.length) return null;
  const conPeso = notas.filter((n) => (n.porcentaje ?? 0) > 0);
  const valor = conPeso.length
    ? conPeso.reduce((t, n) => t + n.nota * (n.porcentaje! / 100), 0)
    : notas.reduce((t, n) => t + n.nota, 0) / notas.length;
  return redondear(valor);
}

// Periodo de una fecha: el configurado que la contiene o, si no hay, el
// semestre (AAAA-1 / AAAA-2).
function periodoDe(fecha: string, periodos: Periodo[]): string {
  const p = periodos.find((x) => fecha >= x.inicio && fecha <= x.fin);
  if (p) return p.nombre;
  const [anio, mes] = fecha.split('-');
  return `${anio}-${Number(mes) <= 6 ? 1 : 2}`;
}

export async function reporteAcademico(
  academyId: number
): Promise<ReporteAcademico> {
  const [config, estudiantes, cursos, matriculas, grupos] = await Promise.all([
    obtenerConfiguracion(academyId),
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
          id: academyCourses.id,
          titulo: academyCourses.title,
          instructor: academyCourses.instructor,
        })
        .from(academyCourses)
        .where(eq(academyCourses.academyId, academyId))
    ),
    opcional(
      db
        .select({
          userId: academyEnrollments.userId,
          courseId: academyEnrollments.courseId,
          completed: academyEnrollments.completed,
          enrolledAt: academyEnrollments.enrolledAt,
        })
        .from(academyEnrollments)
        .where(eq(academyEnrollments.academyId, academyId))
    ),
    opcional(
      db
        .select({
          id: academyGrupos.id,
          courseId: academyGrupos.courseId,
          educadorId: academyGrupos.educadorId,
        })
        .from(academyGrupos)
        .where(eq(academyGrupos.academyId, academyId))
    ),
  ]);

  const grupoIds = grupos.map((g) => g.id);
  const [notas, miembros, marcas] = await Promise.all([
    opcional(
      db
        .select({
          userId: academyActivityGrades.userId,
          courseId: academyLessons.courseId,
          porcentaje: academyActivities.porcentaje,
          nota: academyActivityGrades.nota,
        })
        .from(academyActivityGrades)
        .innerJoin(
          academyActivities,
          eq(academyActivities.id, academyActivityGrades.activityId)
        )
        .innerJoin(
          academyLessons,
          eq(academyLessons.id, academyActivities.lessonId)
        )
        .where(eq(academyActivityGrades.academyId, academyId))
    ),
    grupoIds.length
      ? opcional(
          db
            .select({
              grupoId: academyGrupoEstudiantes.grupoId,
              userId: academyGrupoEstudiantes.userId,
            })
            .from(academyGrupoEstudiantes)
            .where(inArray(academyGrupoEstudiantes.grupoId, grupoIds))
        )
      : Promise.resolve([]),
    grupoIds.length
      ? opcional(
          db
            .select({
              grupoId: academyGrupoSesiones.grupoId,
              userId: academyGrupoAsistencia.userId,
              estado: academyGrupoAsistencia.estado,
            })
            .from(academyGrupoAsistencia)
            .innerJoin(
              academyGrupoSesiones,
              eq(academyGrupoSesiones.id, academyGrupoAsistencia.sesionId)
            )
            .where(inArray(academyGrupoSesiones.grupoId, grupoIds))
        )
      : Promise.resolve([]),
  ]);

  const nombres = new Map<string, string>();
  const educadoresIds = [
    ...new Set(grupos.map((g) => g.educadorId).filter(Boolean)),
  ] as string[];
  if (educadoresIds.length) {
    const filas = await opcional(
      db
        .select({ userId: academyUsers.userId, name: academyUsers.name })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academyId),
            inArray(academyUsers.userId, educadoresIds)
          )
        )
    );
    for (const f of filas) if (f.name) nombres.set(f.userId, f.name);
  }

  const cursoDeGrupo = new Map(grupos.map((g) => [g.id, g.courseId]));
  // Educador de un curso: el del primer grupo con educador o el instructor.
  const educadorDeCurso = new Map<number, string>();
  for (const c of cursos) {
    const g = grupos.find((x) => x.courseId === c.id && x.educadorId);
    educadorDeCurso.set(
      c.id,
      (g?.educadorId && nombres.get(g.educadorId)) ||
        c.instructor?.trim() ||
        'Sin educador'
    );
  }

  // Marcas de asistencia por estudiante y curso.
  const asistenciaDe = new Map<string, string[]>(); // `${userId}|${courseId}`
  const asistenciaUsuario = new Map<string, string[]>();
  for (const m of marcas) {
    const curso = cursoDeGrupo.get(m.grupoId) ?? 0;
    const k = `${m.userId}|${curso}`;
    asistenciaDe.set(k, [...(asistenciaDe.get(k) ?? []), m.estado]);
    asistenciaUsuario.set(m.userId, [
      ...(asistenciaUsuario.get(m.userId) ?? []),
      m.estado,
    ]);
  }

  // Nota final por estudiante y curso.
  const notasDe = new Map<
    string,
    { nota: number; porcentaje: number | null }[]
  >();
  for (const n of notas) {
    const k = `${n.userId}|${n.courseId}`;
    notasDe.set(k, [
      ...(notasDe.get(k) ?? []),
      { nota: Number(n.nota), porcentaje: n.porcentaje },
    ]);
  }
  const finales = new Map<string, number>();
  for (const [k, v] of notasDe) {
    const f = notaFinal(v);
    if (f != null) finales.set(k, f);
  }

  // Cursos de cada estudiante: matrículas más grupos.
  const cursosDe = new Map<string, Set<number>>();
  const agregar = (u: string, c: number | null) => {
    if (!c) return;
    const s = cursosDe.get(u) ?? new Set<number>();
    s.add(c);
    cursosDe.set(u, s);
  };
  for (const m of matriculas) agregar(m.userId, m.courseId);
  for (const m of miembros)
    agregar(m.userId, cursoDeGrupo.get(m.grupoId) ?? null);

  const tituloCurso = new Map(cursos.map((c) => [c.id, c.titulo]));
  const filasEstudiantes: FilaRiesgo[] = estudiantes.map((e) => {
    const datos = (e.datos ?? {}) as Record<string, unknown>;
    const dato = (k: string) =>
      typeof datos[k] === 'string' ? (datos[k] as string).trim() : '';
    const suyos = [...(cursosDe.get(e.userId) ?? [])];
    const notasCursos = suyos
      .map((c) => ({ c, nota: finales.get(`${e.userId}|${c}`) }))
      .filter((x): x is { c: number; nota: number } => x.nota != null);
    const bajoNota = notasCursos
      .filter((x) => x.nota < config.notaMinima)
      .map((x) => ({ curso: tituloCurso.get(x.c) ?? 'Curso', nota: x.nota }));
    const asistenciaCursos = suyos.flatMap((c) => {
      const marcasCurso = asistenciaDe.get(`${e.userId}|${c}`) ?? [];
      const marcadas = marcasCurso.filter((m) => m !== 'excusa').length;
      const porcentaje = porcentajeAsistencia(marcasCurso);
      return porcentaje == null || marcadas < SESIONES_MINIMAS
        ? []
        : [{ courseId: c, curso: tituloCurso.get(c) ?? 'Curso', porcentaje }];
    });
    const estados = asistenciaUsuario.get(e.userId) ?? [];
    const asistencia = porcentajeAsistencia(estados);
    const motivos: FilaRiesgo['motivos'] = [];
    if (
      asistencia != null &&
      estados.filter((x) => x !== 'excusa').length >= SESIONES_MINIMAS &&
      asistencia < config.asistenciaMinima
    ) {
      motivos.push('asistencia');
    }
    if (bajoNota.length) motivos.push('notas');
    return {
      userId: e.userId,
      nombre: e.name ?? e.email,
      email: e.email,
      acudiente: [dato('acudiente_nombre'), dato('acudiente_email')]
        .filter(Boolean)
        .join(' · '),
      activo: e.activo,
      cursos: suyos.length,
      asistencia,
      ausencias: estados.filter((x) => x === 'ausente').length,
      asistenciaCursos,
      acudienteEmail: dato('acudiente_email'),
      notaPromedio: promedio(notasCursos.map((x) => x.nota)),
      bajoNota,
      motivos,
    };
  });

  const filasCursos: FilaCurso[] = cursos.map((c) => {
    const alumnos = [...cursosDe.entries()]
      .filter(([, s]) => s.has(c.id))
      .map(([u]) => u);
    const notasCurso = alumnos
      .map((u) => finales.get(`${u}|${c.id}`))
      .filter((n): n is number => n != null);
    const estados = alumnos.flatMap(
      (u) => asistenciaDe.get(`${u}|${c.id}`) ?? []
    );
    return {
      id: c.id,
      titulo: c.titulo,
      educador: educadorDeCurso.get(c.id) ?? 'Sin educador',
      inscritos: alumnos.length,
      completados: matriculas.filter((m) => m.courseId === c.id && m.completed)
        .length,
      notaPromedio: promedio(notasCurso),
      aprobados: notasCurso.filter((n) => n >= config.notaMinima).length,
      reprobados: notasCurso.filter((n) => n < config.notaMinima).length,
      asistencia: porcentajeAsistencia(estados),
    };
  });

  const porEducador = new Map<string, FilaCurso[]>();
  for (const c of filasCursos) {
    porEducador.set(c.educador, [...(porEducador.get(c.educador) ?? []), c]);
  }
  const filasEducadores: FilaEducador[] = [...porEducador.entries()]
    .map(([educador, cs]) => {
      const ids = new Set(cs.map((c) => c.id));
      const alumnos = [...cursosDe.entries()].filter(([, s]) =>
        [...s].some((c) => ids.has(c))
      );
      const notasEd = alumnos.flatMap(([u, s]) =>
        [...s]
          .filter((c) => ids.has(c))
          .map((c) => finales.get(`${u}|${c}`))
          .filter((n): n is number => n != null)
      );
      const estados = alumnos.flatMap(([u, s]) =>
        [...s]
          .filter((c) => ids.has(c))
          .flatMap((c) => asistenciaDe.get(`${u}|${c}`) ?? [])
      );
      return {
        educador,
        cursos: cs.length,
        estudiantes: alumnos.length,
        notaPromedio: promedio(notasEd),
        asistencia: porcentajeAsistencia(estados),
      };
    })
    .sort((a, b) => b.estudiantes - a.estudiantes);

  // Deserción: estudiantes con matrícula en el periodo que hoy están
  // desactivados (retirados).
  const activo = new Map(estudiantes.map((e) => [e.userId, e.activo]));
  const porPeriodo = new Map<string, Set<string>>();
  for (const m of matriculas) {
    if (!activo.has(m.userId)) continue;
    const p = periodoDe(
      m.enrolledAt.toISOString().slice(0, 10),
      config.periodos
    );
    const s = porPeriodo.get(p) ?? new Set<string>();
    s.add(m.userId);
    porPeriodo.set(p, s);
  }
  const desercion: FilaDesercion[] = [...porPeriodo.entries()]
    .map(([periodo, s]) => {
      const retirados = [...s].filter((u) => activo.get(u) === false).length;
      return {
        periodo,
        matriculados: s.size,
        retirados,
        porcentaje: s.size ? Math.round((retirados / s.size) * 100) : 0,
      };
    })
    .sort((a, b) => b.periodo.localeCompare(a.periodo));

  return {
    notaMinima: config.notaMinima,
    asistenciaMinima: config.asistenciaMinima,
    estudiantes: filasEstudiantes.sort(
      (a, b) =>
        b.motivos.length - a.motivos.length ||
        (a.asistencia ?? 101) - (b.asistencia ?? 101)
    ),
    cursos: filasCursos.sort((a, b) => b.inscritos - a.inscritos),
    educadores: filasEducadores,
    desercion,
  };
}
