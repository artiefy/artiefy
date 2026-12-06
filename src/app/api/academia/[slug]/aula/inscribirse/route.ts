/**
 * POST /api/academia/[slug]/aula/inscribirse  (estudiante de la academia)
 * { courseId } o { programaId } — se inscribe solo (como en Artiefy): los
 * cursos sin costo quedan matriculados; los de costo se pagan con la
 * academia.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  inscribirseCurso,
  inscribirsePrograma,
} from '~/server/academy/aula-inscripcion';
import { respuestaDeError } from '~/server/academy/autorizacion';
import { cuentaDelAula } from '~/server/academy/mora';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta } = await cuentaDelAula(
      (await params).slug,
      ['estudiante'],
      'restringido'
    );
    const body = (await request.json().catch(() => ({}))) as {
      courseId?: unknown;
      programaId?: unknown;
    };
    if (body.programaId != null) {
      const id = Number(body.programaId);
      if (!Number.isInteger(id)) throw new ErrorAcademia('Datos inválidos.');
      return NextResponse.json(
        await inscribirsePrograma(academia.id, cuenta.userId, id)
      );
    }
    const courseId = Number(body.courseId);
    if (!Number.isInteger(courseId))
      throw new ErrorAcademia('Datos inválidos.');
    await inscribirseCurso(academia.id, cuenta.userId, courseId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'aula: inscribirse');
  }
}
