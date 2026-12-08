/**
 * POST /api/academia/[slug]/matriculas  (super-admin de esa academia)
 *
 * { courseId, userIds[] } matricula estudiantes de la academia en un curso
 * de la academia (Lista de Estudiantes › Matricular a Curso). Quien no
 * haya aprobado el prerrequisito del curso (3.2) se omite (`omitidos`).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDeAcademia,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import { matricularEstudiantes } from '~/server/academy/estudiantes';
import { registrarLog } from '~/server/academy/logs';
import { faltantes, textoFaltantes } from '~/server/academy/prerrequisitos';

type Ctx = { params: Promise<{ slug: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia } = await cuentaDeAcademia((await params).slug, [
      'super-admin',
    ]);
    const body = (await request.json().catch(() => ({}))) as {
      courseId?: unknown;
      userIds?: unknown;
    };
    const userIds = Array.isArray(body.userIds)
      ? body.userIds.filter((v): v is string => typeof v === 'string')
      : [];
    const courseId = Number(body.courseId);
    const falta = await faltantes(academia.id, courseId, userIds);
    const permitidos = userIds.filter((u) => !falta.has(u));
    if (userIds.length > 0 && permitidos.length === 0) {
      const [primero] = falta.values();
      throw new ErrorAcademia(
        `${userIds.length === 1 ? 'El estudiante no ha' : 'Ninguno ha'} aprobado el prerrequisito: ${textoFaltantes(primero ?? [])}.`,
        409
      );
    }
    const nuevas = await matricularEstudiantes(
      academia.id,
      courseId,
      permitidos
    );
    await registrarLog(
      academia.id,
      'Estudiantes matriculados',
      `${nuevas} en el curso #${String(body.courseId)}`
    );
    return NextResponse.json({
      ok: true,
      matriculados: nuevas,
      omitidos: falta.size,
    });
  } catch (error) {
    return respuestaDeError(error, 'matriculas: crear');
  }
}
