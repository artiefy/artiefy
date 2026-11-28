import { db } from '~/server/db';
import { academyEnrollments } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { programasConCursos } from './aula';
import { obtenerCurso } from './cursos';

import 'server-only';

// El estudiante de una academia se inscribe solo, como en Artiefy: los
// cursos sin costo quedan matriculados al instante; los que tienen precio se
// pagan con la academia (Finanzas) y la academia lo matricula.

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
  const gratis = programa.cursos.filter((c) => !conCosto(c.individualPrice));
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
  };
}
