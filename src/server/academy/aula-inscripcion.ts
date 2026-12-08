import { db } from '~/server/db';
import { academyEnrollments } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { programasConCursos } from './aula';
import { obtenerCurso } from './cursos';
import { faltantes, textoFaltantes } from './prerrequisitos';

import 'server-only';

// El estudiante de una academia se inscribe solo, como en Artiefy: los
// cursos sin costo quedan matriculados al instante; los que tienen precio se
// pagan con la academia (Finanzas) y la academia lo matricula. Un curso con
// prerrequisito (3.2) pide haber aprobado antes el curso anterior.

const conCosto = (precio: number | null) => precio != null && precio > 0;

export async function inscribirseCurso(
  academyId: number,
  userId: string,
  courseId: number
) {
  const curso = await obtenerCurso(academyId, courseId);
  if (!curso?.isActive || !curso.visibility) {
    throw new ErrorAcademia('Curso no disponible.', 404);
  }
  if (conCosto(curso.individualPrice)) {
    throw new ErrorAcademia(
      `Este curso tiene un costo de $${curso.individualPrice!.toLocaleString('es-CO')}. Comunícate con la academia para pagarlo y te matriculan.`,
      402
    );
  }
  const falta = (await faltantes(academyId, courseId, [userId])).get(userId);
  if (falta) {
    throw new ErrorAcademia(
      `Para inscribirte en «${curso.title}» primero debes aprobar ${textoFaltantes(falta)}.`,
      409
    );
  }
  await db
    .insert(academyEnrollments)
    .values({ academyId, courseId, userId })
    .onConflictDoNothing();
}

/** Inscribe en los cursos sin costo de un programa; avisa los de costo. */
export async function inscribirsePrograma(
  academyId: number,
  userId: string,
  programaId: number
) {
  const programa = (await programasConCursos(academyId)).find(
    (p) => p.id === programaId
  );
  if (!programa) throw new ErrorAcademia('Programa no disponible.', 404);
  const sinCosto = programa.cursos.filter((c) => !conCosto(c.individualPrice));
  // Los que piden aprobar antes otro curso se toman después, uno a uno.
  const bloqueados = await Promise.all(
    sinCosto.map(async (c) =>
      (await faltantes(academyId, c.id, [userId])).has(userId)
    )
  );
  const gratis = sinCosto.filter((_, i) => !bloqueados[i]);
  if (gratis.length > 0) {
    await db
      .insert(academyEnrollments)
      .values(gratis.map((c) => ({ academyId, courseId: c.id, userId })))
      .onConflictDoNothing();
  }
  return {
    inscritos: gratis.length,
    conCosto: programa.cursos
      .filter((c) => conCosto(c.individualPrice))
      .map((c) => c.title),
    conPrerrequisito: sinCosto
      .filter((_, i) => bloqueados[i])
      .map((c) => c.title),
  };
}
