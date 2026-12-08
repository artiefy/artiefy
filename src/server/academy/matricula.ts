import { and, eq } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyEnrollments,
  academyGrupoEstudiantes,
  academyGrupos,
  academyProgramaCursos,
  academyProgramas,
} from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { guardarDato, matricularEstudiantes } from './estudiantes';
import { gruposLlenos, ponerEnEspera } from './grupos';
import { registrarLog } from './logs';
import { aceptarPlan } from './plan-aceptacion';
import { aplicarPlan } from './planes-pago';

import 'server-only';

// Matrícula en un solo paso (requisito 3.4): matricula al estudiante en los
// cursos del programa, le asigna el grupo (o la lista de espera si está
// lleno), arma su plan de cuotas (valor, fecha de inicio y plantilla) y
// registra la constancia de aceptación con fecha y versión: presencial (la
// registra la academia) o en línea (el estudiante la acepta en su estado de
// cuenta). El estado del estudiante pasa a «Estudiante» (matriculado).

const FECHA_RE = /^\d{4}-\d{2}-\d{2}$/;

export async function matriculaCompleta(
  academia: Academia,
  actor: string,
  body: Record<string, unknown>
) {
  const userId = typeof body.userId === 'string' ? body.userId : '';
  const programaId = Number(body.programaId) || null;
  const grupoId = Number(body.grupoId) || null;
  const planId = Number(body.planId) || null;
  const valor = Number(String(body.valorPrograma ?? '').replace(/\D/g, ''));
  const fechaInicio =
    typeof body.fechaInicio === 'string' ? body.fechaInicio : '';
  if (!userId) throw new ErrorAcademia('Elige el estudiante.');
  if (!programaId) throw new ErrorAcademia('Elige el programa.');
  if (!Number.isInteger(valor) || valor <= 0) {
    throw new ErrorAcademia('Escribe el valor del programa.');
  }
  if (!FECHA_RE.test(fechaInicio)) {
    throw new ErrorAcademia('Elige la fecha de inicio.');
  }
  const presencial = body.aceptacion === 'presencial';
  if (presencial && body.confirmo !== true) {
    throw new ErrorAcademia(
      'Confirma que la persona leyó y aceptó el plan de pago.'
    );
  }

  const [programa] = await db
    .select({ id: academyProgramas.id, title: academyProgramas.title })
    .from(academyProgramas)
    .where(
      and(
        eq(academyProgramas.id, programaId),
        eq(academyProgramas.academyId, academia.id)
      )
    )
    .limit(1);
  if (!programa) throw new ErrorAcademia('El programa no es de esta academia.');

  // 1) Cursos del programa.
  const cursos = await db
    .select({ courseId: academyProgramaCursos.courseId })
    .from(academyProgramaCursos)
    .where(eq(academyProgramaCursos.programaId, programaId));
  let matriculas = 0;
  for (const c of cursos) {
    matriculas += await matricularEstudiantes(academia.id, c.courseId, [
      userId,
    ]);
  }

  // 2) Grupo (o lista de espera si está lleno, 3.3).
  let grupo: { nombre: string; enEspera: boolean } | null = null;
  if (grupoId) {
    const [g] = await db
      .select({
        id: academyGrupos.id,
        nombre: academyGrupos.nombre,
        cupo: academyGrupos.cupo,
        courseId: academyGrupos.courseId,
      })
      .from(academyGrupos)
      .where(
        and(
          eq(academyGrupos.id, grupoId),
          eq(academyGrupos.academyId, academia.id)
        )
      )
      .limit(1);
    if (!g) throw new ErrorAcademia('El grupo no es de esta academia.');
    const lleno = (await gruposLlenos([g], userId)).has(g.id);
    if (lleno) {
      await ponerEnEspera(g.id, [userId]);
    } else {
      await db
        .insert(academyGrupoEstudiantes)
        .values({ grupoId: g.id, userId })
        .onConflictDoNothing();
      if (g.courseId) {
        await db
          .insert(academyEnrollments)
          .values({ academyId: academia.id, courseId: g.courseId, userId })
          .onConflictDoNothing();
      }
    }
    grupo = { nombre: g.nombre, enEspera: lleno };
  }

  // 3) Plan de cuotas.
  const datos: [string, string][] = [
    ['valor_programa', String(valor)],
    ['fecha_inicio', fechaInicio],
    ['programa_texto', programa.title],
    ['estado', 'Estudiante'],
  ];
  for (const [campo, v] of datos) {
    await guardarDato(academia.id, [userId], campo, v);
  }
  if (planId) await aplicarPlan(academia.id, userId, planId, actor);

  // 4) Constancia de aceptación con fecha y versión (presencial); en línea
  //    queda pendiente en el estado de cuenta del estudiante (4.3).
  let aceptacionId: number | null = null;
  if (presencial) {
    aceptacionId = await aceptarPlan(academia.id, academia.nombre, userId, {
      aceptadoPor: body.aceptadoPor,
      nombre: body.nombre,
      documento: body.documento,
      ip: null,
      userAgent: `Aceptación presencial registrada por ${actor}`,
    });
  }

  await registrarLog(
    academia.id,
    'Matrícula en un paso',
    `${userId} · ${programa.title} · $${valor}${grupo ? ` · grupo ${grupo.nombre}${grupo.enEspera ? ' (en espera)' : ''}` : ''}${aceptacionId ? ` · aceptación #${aceptacionId}` : ' · aceptación en línea pendiente'}`
  );
  return {
    programa: programa.title,
    matriculas,
    grupo,
    aceptacionId,
  };
}
