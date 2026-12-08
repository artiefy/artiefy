import { and, asc, desc, eq, inArray } from 'drizzle-orm';

import {
  mensajeReservado,
  terminoReservado,
} from '~/lib/academy/lenguaje-regulado';
import { db } from '~/server/db';
import {
  academyCourses,
  academyProgramaCursos,
  academyProgramas,
  ESTADOS_PROGRAMA_ACADEMIA,
  TIPOS_PROGRAMA_ACADEMIA,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { ErrorAcademia } from './academias';

import 'server-only';

// Programas de una academia: agrupan cursos de la academia.
//
// Tipos de formación laboral y académica son oferta ETDH: no se pueden
// publicar (estado activo) sin el número de registro del programa. Un curso
// libre o diplomado de más de 160 horas se marca con un aviso (7.5).

type TipoPrograma = (typeof TIPOS_PROGRAMA_ACADEMIA)[number];
type EstadoPrograma = (typeof ESTADOS_PROGRAMA_ACADEMIA)[number];

export const TIPOS_ETDH: readonly TipoPrograma[] = [
  'formacion_laboral',
  'formacion_academica',
];
export const HORAS_MAX_INFORMAL = 160;

export async function listarProgramas(academyId: number) {
  const [programas, cursos] = await Promise.all([
    withRetry(() =>
      db
        .select()
        .from(academyProgramas)
        .where(eq(academyProgramas.academyId, academyId))
        .orderBy(desc(academyProgramas.createdAt))
    ),
    withRetry(() =>
      db
        .select({
          programaId: academyProgramaCursos.programaId,
          id: academyCourses.id,
          title: academyCourses.title,
          orden: academyProgramaCursos.orden,
          horas: academyProgramaCursos.horas,
        })
        .from(academyProgramaCursos)
        .innerJoin(
          academyCourses,
          eq(academyCourses.id, academyProgramaCursos.courseId)
        )
        .where(eq(academyCourses.academyId, academyId))
        .orderBy(asc(academyProgramaCursos.orden), asc(academyCourses.title))
    ),
  ]);
  // Aparte: sin el SQL de prerrequisitos la columna aún no existe.
  const requieren = await db
    .select({
      programaId: academyProgramaCursos.programaId,
      courseId: academyProgramaCursos.courseId,
    })
    .from(academyProgramaCursos)
    .innerJoin(
      academyProgramas,
      eq(academyProgramas.id, academyProgramaCursos.programaId)
    )
    .where(
      and(
        eq(academyProgramas.academyId, academyId),
        eq(academyProgramaCursos.requiereAnterior, true)
      )
    )
    .catch(() => []);
  return programas.map((p) => ({
    ...p,
    cursos: cursos
      .filter((c) => c.programaId === p.id)
      .map(({ id, title, horas }) => ({
        id,
        title,
        horas,
        requiereAnterior: requieren.some(
          (r) => r.programaId === p.id && r.courseId === id
        ),
      })),
  }));
}

interface DatosPrograma {
  title: string;
  description: string | null;
  isActive: boolean;
  nombreCertificado: string | null;
  tipo: TipoPrograma;
  horas: number | null;
  registroEtdh: string | null;
  tipoCertificado: string | null;
  estado: EstadoPrograma;
  courseIds: number[];
  horasCursos: Record<number, number | null>;
  // Cursos que piden aprobar antes el anterior (3.2).
  requiereAnterior: number[];
}

const texto = (v: unknown, max = 300) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

function horasDe(v: unknown, etiqueta: string): number | null {
  if (v == null || v === '') return null;
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0 || n > 20000) {
    throw new ErrorAcademia(`${etiqueta}: escribe un número entero de horas.`);
  }
  return n;
}

/** Valida el cuerpo; los cursos deben ser de la academia. */
async function validar(
  academyId: number,
  body: Record<string, unknown>
): Promise<DatosPrograma> {
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title) throw new ErrorAcademia('El nombre del programa es obligatorio.');
  const pedidos = Array.isArray(body.courseIds)
    ? [...new Set(body.courseIds.map(Number).filter(Number.isInteger))]
    : [];
  const validos =
    pedidos.length > 0
      ? await db
          .select({ id: academyCourses.id })
          .from(academyCourses)
          .where(
            and(
              eq(academyCourses.academyId, academyId),
              inArray(academyCourses.id, pedidos)
            )
          )
      : [];
  const tipo = TIPOS_PROGRAMA_ACADEMIA.find((t) => t === body.tipo);
  if (body.tipo !== undefined && !tipo) {
    throw new ErrorAcademia('Tipo de programa inválido.');
  }
  // Compatibilidad: quien aún manda solo isActive.
  const estado =
    ESTADOS_PROGRAMA_ACADEMIA.find((e) => e === body.estado) ??
    (body.isActive === false ? 'archivado' : 'activo');
  const registroEtdh = texto(body.registroEtdh, 120);
  const tipoFinal = tipo ?? 'curso_libre';
  if (estado === 'activo' && TIPOS_ETDH.includes(tipoFinal) && !registroEtdh) {
    throw new ErrorAcademia(
      'Un programa de formación laboral o académica (ETDH) no se puede publicar sin el número de registro. Guárdalo como borrador o escribe el registro.'
    );
  }

  // Orden = orden en que llegan los cursos.
  const courseIds = pedidos.filter((id) => validos.some((c) => c.id === id));
  const horasPedidas =
    body.horasCursos && typeof body.horasCursos === 'object'
      ? (body.horasCursos as Record<string, unknown>)
      : {};
  const horasCursos: Record<number, number | null> = {};
  for (const id of courseIds) {
    horasCursos[id] = horasDe(horasPedidas[id], 'Horas del curso');
  }

  // Lenguaje regulado (7.6): sin títulos de la educación formal.
  for (const campo of [body.nombreCertificado, body.tipoCertificado]) {
    const t = terminoReservado(typeof campo === 'string' ? campo : null);
    if (t) throw new ErrorAcademia(mensajeReservado(t));
  }

  // El primero no tiene anterior.
  const requiereAnterior = Array.isArray(body.requiereAnterior)
    ? courseIds.filter(
        (id, i) =>
          i > 0 && (body.requiereAnterior as unknown[]).map(Number).includes(id)
      )
    : [];

  return {
    title: title.slice(0, 200),
    description: texto(body.description, 5000),
    isActive: estado === 'activo',
    nombreCertificado: texto(body.nombreCertificado, 200),
    tipo: tipoFinal,
    horas: horasDe(body.horas, 'Horas del programa'),
    registroEtdh,
    tipoCertificado: texto(body.tipoCertificado, 200),
    estado,
    courseIds,
    horasCursos,
    requiereAnterior,
  };
}

type DatosCursos = Pick<
  DatosPrograma,
  'courseIds' | 'horasCursos' | 'requiereAnterior'
>;

async function guardarCursos(
  programaId: number,
  { courseIds, horasCursos, requiereAnterior }: DatosCursos
) {
  await db
    .delete(academyProgramaCursos)
    .where(eq(academyProgramaCursos.programaId, programaId));
  if (courseIds.length > 0) {
    await db
      .insert(academyProgramaCursos)
      .values(
        courseIds.map((courseId, orden) => ({
          programaId,
          courseId,
          orden,
          horas: horasCursos[courseId] ?? null,
          requiereAnterior: requiereAnterior.includes(courseId),
        }))
      )
      .onConflictDoNothing();
  }
}

export async function crearPrograma(
  academyId: number,
  body: Record<string, unknown>
) {
  const { courseIds, horasCursos, requiereAnterior, ...datos } = await validar(
    academyId,
    body
  );
  const [nuevo] = await db
    .insert(academyProgramas)
    .values({ academyId, ...datos })
    .returning({ id: academyProgramas.id });
  await guardarCursos(nuevo!.id, {
    courseIds,
    horasCursos,
    requiereAnterior,
  });
  return { ...nuevo!, title: datos.title };
}

async function programaDe(academyId: number, id: number) {
  const [fila] = await db
    .select({ id: academyProgramas.id, title: academyProgramas.title })
    .from(academyProgramas)
    .where(
      and(
        eq(academyProgramas.id, id),
        eq(academyProgramas.academyId, academyId)
      )
    )
    .limit(1);
  if (!fila) throw new ErrorAcademia('Programa no encontrado', 404);
  return fila;
}

export async function actualizarPrograma(
  academyId: number,
  id: number,
  body: Record<string, unknown>
) {
  await programaDe(academyId, id);
  const { courseIds, horasCursos, requiereAnterior, ...datos } = await validar(
    academyId,
    body
  );
  await db
    .update(academyProgramas)
    .set(datos)
    .where(eq(academyProgramas.id, id));
  await guardarCursos(id, { courseIds, horasCursos, requiereAnterior });
  return datos.title;
}

export async function eliminarPrograma(academyId: number, id: number) {
  const programa = await programaDe(academyId, id);
  await db.delete(academyProgramas).where(eq(academyProgramas.id, id));
  return programa.title;
}
