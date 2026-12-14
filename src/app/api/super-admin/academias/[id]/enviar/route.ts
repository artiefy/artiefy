/**
 * POST /api/super-admin/academias/[id]/enviar  (solo super-admin de Artiefy)
 *
 * Envía a la academia contenido de Artiefy:
 *   { tipo: 'usuarios', usuarios: [{ email, nombre }], rol }
 *   { tipo: 'curso', courseId, conEducadores? }
 *   { tipo: 'programa', programaId, conEducadores? }
 * Usuarios: las cuentas existentes se vinculan (misma contraseña, aviso por
 * correo). Cursos y programas: se copian (clases, actividades, parámetros).
 * Con soloAcademia: true, el original se borra de Artiefy tras copiarlo.
 */

import { type NextRequest, NextResponse } from 'next/server';

import { academiaPorId, ErrorAcademia } from '~/server/academy/academias';
import {
  esSuperAdminArtiefy,
  respuestaDeError,
} from '~/server/academy/autorizacion';
import {
  borrarCursoDeArtiefy,
  borrarProgramaDeArtiefy,
  enviarCurso,
  enviarPrograma,
  enviarUsuarios,
} from '~/server/academy/envios';
import { registrarLog } from '~/server/academy/logs';
import { esRolAcademia } from '~/server/academy/usuarios';

type Ctx = { params: Promise<{ id: string }> };

export async function POST(request: NextRequest, { params }: Ctx) {
  const userId = await esSuperAdminArtiefy();
  if (!userId) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 });
  }
  try {
    const academia = await academiaPorId(Number((await params).id));
    if (!academia) throw new ErrorAcademia('Academia no encontrada', 404);
    const body = (await request.json().catch(() => ({}))) as Record<
      string,
      unknown
    >;

    if (body.tipo === 'usuarios') {
      if (!esRolAcademia(body.rol)) throw new ErrorAcademia('Rol inválido.');
      // Los usuarios de Artiefy solo van a academias marcadas "de Artiefy".
      if (!academia.esArtiefy) {
        throw new ErrorAcademia(
          'Esta academia no es de Artiefy: no puede recibir usuarios de Artiefy.',
          403
        );
      }
      const usuarios = (Array.isArray(body.usuarios) ? body.usuarios : [])
        .map((u: { email?: unknown; nombre?: unknown }) => ({
          email: typeof u?.email === 'string' ? u.email : '',
          nombre: typeof u?.nombre === 'string' ? u.nombre : '',
        }))
        .filter((u) => u.email);
      if (usuarios.length === 0) {
        throw new ErrorAcademia('No hay usuarios para enviar.');
      }
      const resultados = await enviarUsuarios(
        academia,
        usuarios,
        body.rol,
        body.soloAcademia === true
      );
      return NextResponse.json({ ok: true, resultados });
    }

    const conEducadores = body.conEducadores === true;
    // "Solo en la academia": se copia y luego se borra de Artiefy. Solo si la
    // copia salió bien (enviar* lanza error si no).
    const soloAcademia = body.soloAcademia === true;
    if (body.tipo === 'curso') {
      const courseId = Number(body.courseId);
      const curso = await enviarCurso(
        academia,
        courseId,
        userId,
        conEducadores
      );
      if (soloAcademia) {
        await borrarCursoDeArtiefy(courseId, String(body.titulo ?? ''));
        await registrarLog(
          academia.id,
          'Curso recibido solo para la academia',
          `El curso #${courseId} de Artiefy se borró de Artiefy tras copiarlo.`
        );
      }
      return NextResponse.json({
        ok: true,
        ...curso,
        academia: academia.slug,
        borradoDeArtiefy: soloAcademia,
      });
    }
    if (body.tipo === 'programa') {
      const programaId = Number(body.programaId);
      const programa = await enviarPrograma(
        academia,
        programaId,
        userId,
        conEducadores
      );
      if (soloAcademia) {
        await borrarProgramaDeArtiefy(programaId);
        await registrarLog(
          academia.id,
          'Programa recibido solo para la academia',
          `El programa #${programaId} de Artiefy se borró de Artiefy tras copiarlo (sus cursos siguen en Artiefy).`
        );
      }
      return NextResponse.json({
        borradoDeArtiefy: soloAcademia,
        ok: true,
        ...programa,
        academia: academia.slug,
      });
    }
    throw new ErrorAcademia('Tipo de envío inválido.');
  } catch (error) {
    return respuestaDeError(error, 'enviar a academia');
  }
}
