import {
  and,
  asc,
  count,
  desc,
  eq,
  inArray,
  ne,
  notInArray,
} from 'drizzle-orm';

import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import {
  academyCourses,
  academyEnrollments,
  academyGrupoEspera,
  academyGrupoEstudiantes,
  academyGrupos,
  academyUsers,
  MODALIDADES_GRUPO_ACADEMIA,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import { academiaPorId, ErrorAcademia } from './academias';
import { transporteDe } from './correo';
import {
  guardarFranjas,
  horariosDeGrupos,
  leerFranjas,
  verificarChoques,
} from './horarios';

import 'server-only';

// Grupos de estudiantes de una academia. Como en Artiefy, si el grupo tiene
// curso, sus estudiantes quedan matriculados en él (academy_enrollments).
// Cada grupo tiene educador, modalidad, horario, salón o enlace, periodo
// (fechas) y cupo. Lista de espera (3.3): quien no cabe en un grupo lleno
// queda en espera (academy_grupo_espera) y, cuando se libera un cupo, entra
// el primero de la lista y se le avisa por correo.

type Modalidad = (typeof MODALIDADES_GRUPO_ACADEMIA)[number];

export async function listarGrupos(academyId: number) {
  const [grupos, miembros] = await Promise.all([
    withRetry(() =>
      db
        .select({
          id: academyGrupos.id,
          nombre: academyGrupos.nombre,
          courseId: academyGrupos.courseId,
          curso: academyCourses.title,
          educadorId: academyGrupos.educadorId,
          modalidad: academyGrupos.modalidad,
          horario: academyGrupos.horario,
          lugar: academyGrupos.lugar,
          cupo: academyGrupos.cupo,
          fechaInicio: academyGrupos.fechaInicio,
          fechaFin: academyGrupos.fechaFin,
          createdAt: academyGrupos.createdAt,
        })
        .from(academyGrupos)
        .leftJoin(academyCourses, eq(academyCourses.id, academyGrupos.courseId))
        .where(eq(academyGrupos.academyId, academyId))
        .orderBy(desc(academyGrupos.createdAt))
    ),
    withRetry(() =>
      db
        .select({
          grupoId: academyGrupoEstudiantes.grupoId,
          userId: academyGrupoEstudiantes.userId,
          name: academyUsers.name,
          email: academyUsers.email,
        })
        .from(academyGrupoEstudiantes)
        .innerJoin(
          academyGrupos,
          eq(academyGrupos.id, academyGrupoEstudiantes.grupoId)
        )
        .leftJoin(
          academyUsers,
          and(
            eq(academyUsers.userId, academyGrupoEstudiantes.userId),
            eq(academyUsers.academyId, academyId)
          )
        )
        .where(eq(academyGrupos.academyId, academyId))
        .orderBy(asc(academyUsers.name))
    ),
  ]);
  const espera = await db
    .select({
      grupoId: academyGrupoEspera.grupoId,
      userId: academyGrupoEspera.userId,
      name: academyUsers.name,
      email: academyUsers.email,
      desde: academyGrupoEspera.createdAt,
    })
    .from(academyGrupoEspera)
    .innerJoin(academyGrupos, eq(academyGrupos.id, academyGrupoEspera.grupoId))
    .leftJoin(
      academyUsers,
      and(
        eq(academyUsers.userId, academyGrupoEspera.userId),
        eq(academyUsers.academyId, academyId)
      )
    )
    .where(eq(academyGrupos.academyId, academyId))
    .orderBy(asc(academyGrupoEspera.createdAt), asc(academyGrupoEspera.id))
    // SQL pendiente: sin lista de espera.
    .catch(() => []);
  const horarios = await horariosDeGrupos(grupos.map((g) => g.id));
  return grupos.map((g) => ({
    ...g,
    // Franjas de clase (3.5).
    horarios: horarios
      .filter((h) => h.grupoId === g.id)
      .map(({ dia, horaInicio, horaFin }) => ({ dia, horaInicio, horaFin })),
    estudiantes: miembros
      .filter((m) => m.grupoId === g.id)
      .map(({ userId, name, email }) => ({ userId, name, email })),
    espera: espera
      .filter((m) => m.grupoId === g.id)
      .map(({ userId, name, email, desde }) => ({
        userId,
        name,
        email,
        desde,
      })),
  }));
}

interface DatosGrupo {
  nombre: string;
  courseId: number | null;
  educadorId: string | null;
  modalidad: Modalidad | null;
  horario: string | null;
  lugar: string | null;
  cupo: number | null;
  fechaInicio: string | null;
  fechaFin: string | null;
  userIds: string[];
  // Lista de espera, en orden.
  esperaIds: string[];
}

const texto = (v: unknown, max = 300) =>
  typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null;

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;
function fecha(v: unknown, etiqueta: string): string | null {
  if (v == null || v === '') return null;
  if (typeof v !== 'string' || !FECHA_RE.test(v)) {
    throw new ErrorAcademia(`${etiqueta} no es una fecha válida.`);
  }
  return v;
}

const excedeCupo = (cupo: number, n: number) =>
  new ErrorAcademia(
    `El grupo tiene cupo para ${cupo} y quedarían ${n} estudiantes. Sube el cupo o quita estudiantes.`
  );

/** Valida el cuerpo: curso y estudiantes deben ser de la academia. */
async function validar(
  academyId: number,
  body: Record<string, unknown>
): Promise<DatosGrupo> {
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!nombre) throw new ErrorAcademia('El nombre del grupo es obligatorio.');

  let courseId: number | null = null;
  if (body.courseId != null && body.courseId !== '') {
    const [curso] = await db
      .select({ id: academyCourses.id })
      .from(academyCourses)
      .where(
        and(
          eq(academyCourses.id, Number(body.courseId)),
          eq(academyCourses.academyId, academyId)
        )
      )
      .limit(1);
    if (!curso) throw new ErrorAcademia('El curso no es de esta academia.');
    courseId = curso.id;
  }

  const ids = (v: unknown) =>
    Array.isArray(v)
      ? [...new Set(v.filter((x): x is string => typeof x === 'string'))]
      : [];
  const pedidos = ids(body.userIds);
  const pedidosEspera = ids(body.esperaIds);
  const todos = [...new Set([...pedidos, ...pedidosEspera])];
  const validos =
    todos.length > 0
      ? await db
          .select({ userId: academyUsers.userId })
          .from(academyUsers)
          .where(
            and(
              eq(academyUsers.academyId, academyId),
              eq(academyUsers.role, 'estudiante'),
              inArray(academyUsers.userId, todos)
            )
          )
      : [];
  const esValido = (u: string) => validos.some((v) => v.userId === u);
  let educadorId: string | null = null;
  if (typeof body.educadorId === 'string' && body.educadorId) {
    const [educador] = await db
      .select({ userId: academyUsers.userId })
      .from(academyUsers)
      .where(
        and(
          eq(academyUsers.academyId, academyId),
          eq(academyUsers.role, 'educador'),
          eq(academyUsers.userId, body.educadorId)
        )
      )
      .limit(1);
    if (!educador) {
      throw new ErrorAcademia('El educador no es de esta academia.');
    }
    educadorId = educador.userId;
  }

  const modalidad =
    MODALIDADES_GRUPO_ACADEMIA.find((m) => m === body.modalidad) ?? null;
  if (body.modalidad && !modalidad) {
    throw new ErrorAcademia('Modalidad inválida.');
  }

  let cupo: number | null = null;
  if (body.cupo != null && body.cupo !== '') {
    cupo = Number(body.cupo);
    if (!Number.isInteger(cupo) || cupo <= 0 || cupo > 10000) {
      throw new ErrorAcademia('El cupo debe ser un número entero mayor que 0.');
    }
  }

  const fechaInicio = fecha(body.fechaInicio, 'La fecha de inicio');
  const fechaFin = fecha(body.fechaFin, 'La fecha de fin');
  if (fechaInicio && fechaFin && fechaFin < fechaInicio) {
    throw new ErrorAcademia('La fecha de fin es anterior a la de inicio.');
  }

  // En el orden en que llegan: si no caben, los últimos quedan en espera.
  const userIds = pedidos.filter(esValido);
  const esperaIds = pedidosEspera.filter(
    (u) => esValido(u) && !userIds.includes(u)
  );

  return {
    nombre: nombre.slice(0, 200),
    courseId,
    educadorId,
    modalidad,
    horario: texto(body.horario),
    lugar: texto(body.lugar, 500),
    cupo,
    fechaInicio,
    fechaFin,
    userIds,
    esperaIds,
  };
}

/**
 * Grupos (de los dados) sin cupo para sumar a `userId`: los que ya tienen
 * tantos estudiantes, sin contarlo a él, como su cupo.
 */
export async function gruposLlenos(
  grupos: { id: number; cupo: number | null }[],
  userId: string
): Promise<Set<number>> {
  const conCupo = grupos.filter((g) => g.cupo != null);
  if (conCupo.length === 0) return new Set();
  const ocupados = await db
    .select({ grupoId: academyGrupoEstudiantes.grupoId, n: count() })
    .from(academyGrupoEstudiantes)
    .where(
      and(
        inArray(
          academyGrupoEstudiantes.grupoId,
          conCupo.map((g) => g.id)
        ),
        ne(academyGrupoEstudiantes.userId, userId)
      )
    )
    .groupBy(academyGrupoEstudiantes.grupoId);
  return new Set(
    conCupo
      .filter(
        (g) => (ocupados.find((o) => o.grupoId === g.id)?.n ?? 0) >= g.cupo!
      )
      .map((g) => g.id)
  );
}

/** Pone a estudiantes al final de la lista de espera de un grupo. */
export async function ponerEnEspera(grupoId: number, userIds: string[]) {
  if (userIds.length === 0) return;
  // Un solo INSERT: el id (serial) conserva el orden dentro del mismo instante.
  await db
    .insert(academyGrupoEspera)
    .values(userIds.map((userId) => ({ grupoId, userId })))
    .onConflictDoNothing();
}

/** Deja la lista de espera del grupo exactamente en `userIds`. */
async function sincronizarEspera(grupoId: number, userIds: string[]) {
  const borrar = db
    .delete(academyGrupoEspera)
    .where(
      userIds.length
        ? and(
            eq(academyGrupoEspera.grupoId, grupoId),
            notInArray(academyGrupoEspera.userId, userIds)
          )
        : eq(academyGrupoEspera.grupoId, grupoId)
    );
  if (userIds.length === 0) {
    // Sin SQL de lista de espera no hay nada que borrar.
    await borrar.catch(() => undefined);
    return;
  }
  await borrar;
  await ponerEnEspera(grupoId, userIds);
}

const escapar = (t: string) =>
  t.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!
  );

/** Correo a quien entra a un grupo desde la lista de espera. */
async function avisarCupo(
  academyId: number,
  grupo: { nombre: string; curso: string | null },
  userIds: string[]
) {
  try {
    const academia = await academiaPorId(academyId);
    if (!academia) return;
    const [correo, cuentas] = await Promise.all([
      transporteDe(academia),
      db
        .select({ email: academyUsers.email, name: academyUsers.name })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academyId),
            inArray(academyUsers.userId, userIds)
          )
        ),
    ]);
    const donde = grupo.curso
      ? `el grupo «${grupo.nombre}» (${grupo.curso})`
      : `el grupo «${grupo.nombre}»`;
    const enlace = urlAcademia(academia.slug, '/sign-in');
    for (const c of cuentas) {
      if (!c.email) continue;
      const saludo = c.name ? `Hola, ${c.name}:` : 'Hola:';
      const linea = `Se liberó un cupo en ${donde} y ya quedaste inscrito. Estabas en la lista de espera.`;
      await correo.transporte
        .sendMail({
          from: correo.from,
          replyTo: correo.replyTo,
          to: c.email,
          subject: `${academia.nombre}: se liberó un cupo para ti`,
          html: `<div style="font-family:sans-serif">
            <p>${escapar(saludo)}</p>
            <p>${escapar(linea)}</p>
            <p><a href="${enlace}">Ir a la academia</a></p>
          </div>`,
          text: `${saludo}\n${linea}\n${enlace}`,
        })
        .catch((error: unknown) =>
          console.error('grupos: aviso de cupo', c.email, error)
        );
    }
  } catch (error) {
    console.error('grupos: aviso de cupo', error);
  }
}

/**
 * Llena los cupos libres del grupo con la lista de espera (el primero en
 * llegar entra primero), los matricula en el curso y les avisa. Devuelve a
 * quiénes entraron.
 */
export async function promoverEspera(
  academyId: number,
  grupoId: number
): Promise<string[]> {
  const [grupo] = await db
    .select({
      cupo: academyGrupos.cupo,
      courseId: academyGrupos.courseId,
      nombre: academyGrupos.nombre,
      curso: academyCourses.title,
    })
    .from(academyGrupos)
    .leftJoin(academyCourses, eq(academyCourses.id, academyGrupos.courseId))
    .where(
      and(eq(academyGrupos.id, grupoId), eq(academyGrupos.academyId, academyId))
    )
    .limit(1);
  if (!grupo) return [];
  const [{ n } = { n: 0 }] = await db
    .select({ n: count() })
    .from(academyGrupoEstudiantes)
    .where(eq(academyGrupoEstudiantes.grupoId, grupoId));
  const libres = grupo.cupo == null ? null : grupo.cupo - n;
  if (libres != null && libres <= 0) return [];

  const consulta = db
    .select({ userId: academyGrupoEspera.userId })
    .from(academyGrupoEspera)
    .where(eq(academyGrupoEspera.grupoId, grupoId))
    .orderBy(asc(academyGrupoEspera.createdAt), asc(academyGrupoEspera.id));
  const siguientes = await (
    libres == null ? consulta : consulta.limit(libres)
  ).catch(() => []);
  const userIds = siguientes.map((f) => f.userId);
  if (userIds.length === 0) return [];

  await db
    .insert(academyGrupoEstudiantes)
    .values(userIds.map((userId) => ({ grupoId, userId })))
    .onConflictDoNothing();
  await db
    .delete(academyGrupoEspera)
    .where(
      and(
        eq(academyGrupoEspera.grupoId, grupoId),
        inArray(academyGrupoEspera.userId, userIds)
      )
    );
  if (grupo.courseId != null) {
    const courseId = grupo.courseId;
    await db
      .insert(academyEnrollments)
      .values(userIds.map((userId) => ({ academyId, courseId, userId })))
      .onConflictDoNothing();
  }
  await avisarCupo(academyId, grupo, userIds);
  return userIds;
}

export interface ResultadoMiembros {
  // Seleccionados que no cupieron y quedaron en espera.
  enEspera: number;
  // Entraron desde la lista de espera.
  promovidos: number;
}

async function guardarMiembros(
  academyId: number,
  grupoId: number,
  { courseId, cupo, userIds, esperaIds }: DatosGrupo
): Promise<ResultadoMiembros> {
  const previos = new Set(
    (
      await db
        .select({ userId: academyGrupoEstudiantes.userId })
        .from(academyGrupoEstudiantes)
        .where(eq(academyGrupoEstudiantes.grupoId, grupoId))
    ).map((f) => f.userId)
  );
  // Quien ya estaba conserva su cupo; los nuevos entran en orden.
  const siguen = userIds.filter((u) => previos.has(u));
  if (cupo != null && siguen.length > cupo) {
    throw excedeCupo(cupo, siguen.length);
  }
  const ordenados = [...siguen, ...userIds.filter((u) => !previos.has(u))];
  const miembros = cupo == null ? ordenados : ordenados.slice(0, cupo);
  const sobrantes = cupo == null ? [] : ordenados.slice(cupo);
  const espera = [
    ...esperaIds.filter((u) => !miembros.includes(u)),
    ...sobrantes.filter((u) => !esperaIds.includes(u)),
  ];

  // Primero la espera: sin su SQL falla aquí, antes de tocar el grupo.
  await sincronizarEspera(grupoId, espera);

  await db
    .delete(academyGrupoEstudiantes)
    .where(eq(academyGrupoEstudiantes.grupoId, grupoId));
  if (miembros.length > 0) {
    await db
      .insert(academyGrupoEstudiantes)
      .values(miembros.map((userId) => ({ grupoId, userId })))
      .onConflictDoNothing();
    if (courseId != null) {
      await db
        .insert(academyEnrollments)
        .values(miembros.map((userId) => ({ academyId, courseId, userId })))
        .onConflictDoNothing();
    }
  }
  const promovidos = espera.length
    ? await promoverEspera(academyId, grupoId)
    : [];
  return { enEspera: sobrantes.length, promovidos: promovidos.length };
}

export async function crearGrupo(
  academyId: number,
  body: Record<string, unknown>
) {
  const datos = await validar(academyId, body);
  // Horario y choques de educador o salón (3.5), antes de guardar nada.
  const franjas = leerFranjas(body.horarios);
  await verificarChoques(academyId, null, { ...datos, franjas });
  const { userIds: _miembros, esperaIds: _espera, ...columnas } = datos;
  const [nuevo] = await db
    .insert(academyGrupos)
    .values({ academyId, ...columnas })
    .returning({ id: academyGrupos.id });
  await guardarFranjas(nuevo!.id, franjas);
  const resultado = await guardarMiembros(academyId, nuevo!.id, datos);
  return { id: nuevo!.id, nombre: datos.nombre, ...resultado };
}

async function grupoDe(academyId: number, id: number) {
  const [fila] = await db
    .select({ id: academyGrupos.id, nombre: academyGrupos.nombre })
    .from(academyGrupos)
    .where(
      and(eq(academyGrupos.id, id), eq(academyGrupos.academyId, academyId))
    )
    .limit(1);
  if (!fila) throw new ErrorAcademia('Grupo no encontrado', 404);
  return fila;
}

export async function actualizarGrupo(
  academyId: number,
  id: number,
  body: Record<string, unknown>
) {
  await grupoDe(academyId, id);
  const datos = await validar(academyId, body);
  const franjas = leerFranjas(body.horarios);
  await verificarChoques(academyId, id, { ...datos, franjas });
  const { userIds: _miembros, esperaIds: _espera, ...columnas } = datos;
  await db.update(academyGrupos).set(columnas).where(eq(academyGrupos.id, id));
  await guardarFranjas(id, franjas);
  const resultado = await guardarMiembros(academyId, id, datos);
  return { nombre: datos.nombre, ...resultado };
}

/** Borra el grupo; las matrículas de sus estudiantes en el curso se conservan. */
export async function eliminarGrupo(academyId: number, id: number) {
  const grupo = await grupoDe(academyId, id);
  await db.delete(academyGrupos).where(eq(academyGrupos.id, id));
  return grupo.nombre;
}
