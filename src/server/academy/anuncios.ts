import { and, desc, eq, inArray } from 'drizzle-orm';

import { urlLogo } from '~/lib/academy/marca';
import { db } from '~/server/db';
import {
  academyAnuncioEnvios,
  academyAnuncios,
  academyEnrollments,
  academyEstudianteDatos,
  academyGrupoEstudiantes,
  academyGrupos,
  academyProgramaCursos,
  academyProgramas,
  academyUsers,
} from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { transporteDe } from './correo';
import { registrarLog } from './logs';

import 'server-only';

// Anuncios de la academia (requisito 8.4): correo con la marca de la
// academia a un grupo, a un programa o a todos sus estudiantes activos, con
// o sin sus acudientes. Cada envío queda en el historial como entregado o
// fallido.

const CORREO_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const MAX_DESTINOS = 500;
const escapar = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!
  );

async function destinatarios(
  academyId: number,
  tipo: 'todos' | 'grupo' | 'programa',
  id: number | null
): Promise<{ nombre: string; userIds: string[] }> {
  if (tipo === 'grupo') {
    const [g] = await db
      .select({ nombre: academyGrupos.nombre })
      .from(academyGrupos)
      .where(
        and(
          eq(academyGrupos.id, id ?? 0),
          eq(academyGrupos.academyId, academyId)
        )
      )
      .limit(1);
    if (!g) throw new ErrorAcademia('Elige un grupo de la academia.');
    const filas = await db
      .select({ userId: academyGrupoEstudiantes.userId })
      .from(academyGrupoEstudiantes)
      .where(eq(academyGrupoEstudiantes.grupoId, id!));
    return { nombre: `Grupo ${g.nombre}`, userIds: filas.map((f) => f.userId) };
  }
  if (tipo === 'programa') {
    const [p] = await db
      .select({ title: academyProgramas.title })
      .from(academyProgramas)
      .where(
        and(
          eq(academyProgramas.id, id ?? 0),
          eq(academyProgramas.academyId, academyId)
        )
      )
      .limit(1);
    if (!p) throw new ErrorAcademia('Elige un programa de la academia.');
    const filas = await db
      .selectDistinct({ userId: academyEnrollments.userId })
      .from(academyEnrollments)
      .innerJoin(
        academyProgramaCursos,
        eq(academyProgramaCursos.courseId, academyEnrollments.courseId)
      )
      .where(
        and(
          eq(academyEnrollments.academyId, academyId),
          eq(academyProgramaCursos.programaId, id!)
        )
      );
    return {
      nombre: `Programa ${p.title}`,
      userIds: filas.map((f) => f.userId),
    };
  }
  const filas = await db
    .select({ userId: academyUsers.userId })
    .from(academyUsers)
    .where(
      and(
        eq(academyUsers.academyId, academyId),
        eq(academyUsers.role, 'estudiante'),
        eq(academyUsers.activo, true)
      )
    );
  return {
    nombre: 'Todos los estudiantes',
    userIds: filas.map((f) => f.userId),
  };
}

export async function enviarAnuncio(
  academia: Academia,
  actor: string,
  body: Record<string, unknown>
) {
  const tipo =
    body.destinoTipo === 'grupo' || body.destinoTipo === 'programa'
      ? body.destinoTipo
      : 'todos';
  const destinoId = tipo === 'todos' ? null : Number(body.destinoId);
  const asunto = typeof body.asunto === 'string' ? body.asunto.trim() : '';
  const mensaje = typeof body.mensaje === 'string' ? body.mensaje.trim() : '';
  if (asunto.length < 3) throw new ErrorAcademia('Escribe el asunto.');
  if (mensaje.length < 5) throw new ErrorAcademia('Escribe el mensaje.');
  const incluirAcudientes = body.incluirAcudientes === true;

  const { nombre, userIds } = await destinatarios(academia.id, tipo, destinoId);
  if (!userIds.length)
    throw new ErrorAcademia('Ese destino no tiene estudiantes.');

  const cuentas = await db
    .select({
      userId: academyUsers.userId,
      email: academyUsers.email,
      activo: academyUsers.activo,
      datos: academyEstudianteDatos.datos,
    })
    .from(academyUsers)
    .leftJoin(
      academyEstudianteDatos,
      and(
        eq(academyEstudianteDatos.userId, academyUsers.userId),
        eq(academyEstudianteDatos.academyId, academia.id)
      )
    )
    .where(
      and(
        eq(academyUsers.academyId, academia.id),
        inArray(academyUsers.userId, userIds)
      )
    );
  const destinos = new Map<string, 'estudiante' | 'acudiente'>();
  for (const c of cuentas) {
    if (!c.activo) continue;
    if (CORREO_RE.test(c.email))
      destinos.set(c.email.toLowerCase(), 'estudiante');
    const acudiente = (c.datos as Record<string, unknown> | null)
      ?.acudiente_email;
    if (
      incluirAcudientes &&
      typeof acudiente === 'string' &&
      CORREO_RE.test(acudiente.trim())
    ) {
      const e = acudiente.trim().toLowerCase();
      if (!destinos.has(e)) destinos.set(e, 'acudiente');
    }
  }
  if (destinos.size > MAX_DESTINOS) {
    throw new ErrorAcademia(
      `Son ${destinos.size} destinatarios: el máximo por anuncio es ${MAX_DESTINOS}.`
    );
  }

  const [anuncio] = await db
    .insert(academyAnuncios)
    .values({
      academyId: academia.id,
      destinoTipo: tipo,
      destinoId,
      destinoNombre: nombre,
      asunto: asunto.slice(0, 200),
      mensaje: mensaje.slice(0, 10000),
      incluirAcudientes,
      total: destinos.size,
      creadoPor: actor,
    })
    .returning({ id: academyAnuncios.id });

  const logo = urlLogo(academia.logoKey);
  const html = `<div style="font-family:sans-serif;max-width:600px">
    ${logo ? `<img src="${logo}" alt="${escapar(academia.nombre)}" style="max-height:56px;margin-bottom:12px">` : `<h2 style="color:${academia.colorPrimario}">${escapar(academia.nombre)}</h2>`}
    <div style="white-space:pre-line">${escapar(mensaje)}</div>
  </div>`;
  const correo = await transporteDe(academia);
  let entregados = 0;
  let fallidos = 0;
  for (const [email, tipoDestino] of destinos) {
    let error: string | null = null;
    try {
      await correo.transporte.sendMail({
        from: correo.from,
        replyTo: correo.replyTo,
        to: email,
        subject: asunto,
        html,
        text: mensaje,
      });
      entregados++;
    } catch (e) {
      fallidos++;
      error = e instanceof Error ? e.message.slice(0, 300) : 'Error al enviar';
    }
    await db.insert(academyAnuncioEnvios).values({
      anuncioId: anuncio!.id,
      email,
      tipo: tipoDestino,
      estado: error ? 'fallido' : 'entregado',
      error,
    });
  }
  await db
    .update(academyAnuncios)
    .set({ entregados, fallidos })
    .where(eq(academyAnuncios.id, anuncio!.id));
  await registrarLog(
    academia.id,
    'Anuncio enviado',
    `${nombre}: «${asunto.slice(0, 80)}» · ${entregados} entregados, ${fallidos} fallidos`
  );
  return { id: anuncio!.id, total: destinos.size, entregados, fallidos };
}

export async function listarAnuncios(academyId: number) {
  const anuncios = await db
    .select()
    .from(academyAnuncios)
    .where(eq(academyAnuncios.academyId, academyId))
    .orderBy(desc(academyAnuncios.createdAt))
    .limit(50);
  const envios = anuncios.length
    ? await db
        .select({
          anuncioId: academyAnuncioEnvios.anuncioId,
          email: academyAnuncioEnvios.email,
          tipo: academyAnuncioEnvios.tipo,
          estado: academyAnuncioEnvios.estado,
          error: academyAnuncioEnvios.error,
        })
        .from(academyAnuncioEnvios)
        .where(
          inArray(
            academyAnuncioEnvios.anuncioId,
            anuncios.map((a) => a.id)
          )
        )
    : [];
  return anuncios.map((a) => ({
    ...a,
    createdAt: a.createdAt.toISOString(),
    envios: envios.filter((e) => e.anuncioId === a.id),
  }));
}
