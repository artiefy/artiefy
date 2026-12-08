/**
 * /api/academia/[slug]/cursos/[id]/estudiantes  (super-admin de esa academia)
 *
 * GET    — estudiantes matriculados con sus notas y las actividades del curso.
 * PUT    — { activityId, userId, nota | null, motivo? } guarda (o borra) una
 *          nota. Con las notas cerradas exige motivo (auditoría, 3.7).
 * POST   — { accion: 'cerrar', periodo? } cierra las notas del curso;
 *          { accion: 'reabrir', motivo } las reabre (solo super-admin).
 * PATCH  — { userIds[], completed } marca o desmarca el curso como completo.
 * DELETE ?userId= — quita al estudiante del curso (y sus notas).
 */

import { type NextRequest, NextResponse } from 'next/server';

import { ErrorAcademia } from '~/server/academy/academias';
import {
  cuentaDelCurso,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  cerrarNotas,
  cierreVigente,
  reabrirNotas,
} from '~/server/academy/cierre-notas';
import {
  estudiantesDelCurso,
  guardarNota,
  marcarCompletado,
  quitarDelCurso,
} from '~/server/academy/contenido';
import { registrarLog } from '~/server/academy/logs';

type Ctx = { params: Promise<{ slug: string; id: string }> };

const resolver = async (params: Ctx['params']) => {
  const { slug, id } = await params;
  // Super-admin, o el educador del curso (como en Artiefy).
  const { academia, cuenta } = await cuentaDelCurso(slug, {
    curso: Number(id),
  });
  return { academia, cuenta, courseId: Number(id) };
};

export async function GET(_request: NextRequest, { params }: Ctx) {
  try {
    const { academia, courseId } = await resolver(params);
    const [datos, cierre] = await Promise.all([
      estudiantesDelCurso(academia.id, courseId),
      cierreVigente(academia.id, courseId),
    ]);
    return NextResponse.json({ ...datos, cierre });
  } catch (error) {
    return respuestaDeError(error, 'curso: estudiantes');
  }
}

export async function PUT(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta, courseId } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;
    await guardarNota(academia.id, courseId, body, cuenta.userId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'curso: nota');
  }
}

export async function POST(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, cuenta, courseId } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as {
      accion?: unknown;
      periodo?: unknown;
      motivo?: unknown;
    };
    if (body.accion === 'cerrar') {
      await cerrarNotas(academia.id, courseId, cuenta.userId, body.periodo);
    } else if (body.accion === 'reabrir') {
      if (cuenta.role !== 'super-admin') {
        throw new ErrorAcademia(
          'Solo el super-admin de la academia puede reabrir las notas.',
          403
        );
      }
      await reabrirNotas(academia.id, courseId, cuenta.userId, body.motivo);
    } else {
      throw new ErrorAcademia('Acción inválida.');
    }
    return NextResponse.json({
      ok: true,
      cierre: await cierreVigente(academia.id, courseId),
    });
  } catch (error) {
    return respuestaDeError(error, 'curso: cierre de notas');
  }
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, courseId } = await resolver(params);
    const body = (await request.json().catch(() => ({}))) as {
      userIds?: unknown;
      completed?: unknown;
    };
    const userIds = Array.isArray(body.userIds)
      ? body.userIds.filter((v): v is string => typeof v === 'string')
      : [];
    await marcarCompletado(
      academia.id,
      courseId,
      userIds,
      body.completed === true
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'curso: completados');
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  try {
    const { academia, courseId } = await resolver(params);
    const userId = request.nextUrl.searchParams.get('userId') ?? '';
    await quitarDelCurso(academia.id, courseId, userId);
    await registrarLog(
      academia.id,
      'Estudiante quitado del curso',
      `${userId} · curso #${courseId}`
    );
    return NextResponse.json({ ok: true });
  } catch (error) {
    return respuestaDeError(error, 'curso: quitar estudiante');
  }
}
