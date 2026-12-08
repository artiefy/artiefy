import { and, eq, gt, isNull } from 'drizzle-orm';
import { createHash, randomBytes } from 'node:crypto';

import { urlAcademia } from '~/lib/academy/host';
import { db } from '~/server/db';
import { academyInvitaciones } from '~/server/db/schema';

import { type Academia, ErrorAcademia } from './academias';
import { transporteDe } from './correo';
import { registrarLog } from './logs';
import { agregarUsuario, esRolAcademia, ETIQUETA_ROL } from './usuarios';

import 'server-only';

// Invitaciones por correo (requisito 2.4): enlace de un solo uso que vence a
// las 72 horas. Solo se guarda el hash del token. Al abrirlo y aceptar, se
// crea (o vincula) la cuenta y se le envían sus credenciales; el enlace ya
// no vuelve a servir.

const HORAS_VIGENCIA = 72;
const hash = (token: string) =>
  createHash('sha256').update(token).digest('hex');
const escapar = (s: string) =>
  s.replace(
    /[&<>"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!
  );

export async function invitarUsuario(
  academia: Academia,
  actor: string,
  body: Record<string, unknown>
) {
  const email =
    typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
  const nombre = typeof body.nombre === 'string' ? body.nombre.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new ErrorAcademia('El correo no es válido.');
  }
  if (!nombre) throw new ErrorAcademia('El nombre es obligatorio.');
  if (!esRolAcademia(body.rol)) throw new ErrorAcademia('Rol inválido.');
  const rol = body.rol;

  const token = randomBytes(24).toString('base64url');
  const expiraAt = new Date(Date.now() + HORAS_VIGENCIA * 3_600_000);
  await db.insert(academyInvitaciones).values({
    academyId: academia.id,
    email,
    nombre: nombre.slice(0, 200),
    rol,
    tokenHash: hash(token),
    expiraAt,
    creadoPor: actor,
  });

  const enlace = urlAcademia(academia.slug, `/invitacion/${token}`);
  const { transporte, from, replyTo } = await transporteDe(academia);
  await transporte.sendMail({
    from,
    replyTo,
    to: email,
    subject: `Te invitaron a ${academia.nombre}`,
    html: `
      <h2 style="color:${academia.colorPrimario}">¡Hola, ${escapar(nombre)}!</h2>
      <p>${escapar(academia.nombre)} te invita como <strong>${ETIQUETA_ROL[rol]}</strong>.</p>
      <p><a href="${enlace}" target="_blank">Aceptar la invitación</a></p>
      <p style="color:#666">El enlace sirve una sola vez y vence en ${HORAS_VIGENCIA} horas.</p>
    `,
    text: `Hola, ${nombre}. ${academia.nombre} te invita como ${ETIQUETA_ROL[rol]}.\nAcepta la invitación en ${enlace}\nEl enlace sirve una sola vez y vence en ${HORAS_VIGENCIA} horas.`,
  });
  await registrarLog(
    academia.id,
    'Invitación enviada',
    `${email} (${rol}) · vence ${expiraAt.toISOString()}`
  );
  return { email, expiraAt: expiraAt.toISOString() };
}

/** Invitación vigente del token (sin usar y sin vencer), o null. */
export async function invitacionVigente(academyId: number, token: string) {
  if (!/^[\w-]{20,80}$/.test(token)) return null;
  const [fila] = await db
    .select({
      id: academyInvitaciones.id,
      email: academyInvitaciones.email,
      nombre: academyInvitaciones.nombre,
      rol: academyInvitaciones.rol,
      expiraAt: academyInvitaciones.expiraAt,
    })
    .from(academyInvitaciones)
    .where(
      and(
        eq(academyInvitaciones.academyId, academyId),
        eq(academyInvitaciones.tokenHash, hash(token)),
        isNull(academyInvitaciones.usadaAt),
        gt(academyInvitaciones.expiraAt, new Date())
      )
    )
    .limit(1)
    .catch(() => []);
  return fila ?? null;
}

/** Acepta la invitación: la marca usada y crea o vincula la cuenta. */
export async function aceptarInvitacion(academia: Academia, token: string) {
  const inv = await invitacionVigente(academia.id, token);
  if (!inv || !esRolAcademia(inv.rol)) {
    throw new ErrorAcademia(
      'La invitación no existe, ya se usó o venció. Pide una nueva a la academia.',
      410
    );
  }
  // Se marca primero: si dos pestañas la aceptan a la vez, solo una gana.
  const [marcada] = await db
    .update(academyInvitaciones)
    .set({ usadaAt: new Date() })
    .where(
      and(
        eq(academyInvitaciones.id, inv.id),
        isNull(academyInvitaciones.usadaAt)
      )
    )
    .returning({ id: academyInvitaciones.id });
  if (!marcada) {
    throw new ErrorAcademia('Esta invitación ya se usó.', 410);
  }
  const r = await agregarUsuario(academia, {
    email: inv.email,
    nombre: inv.nombre,
    rol: inv.rol,
  });
  await registrarLog(
    academia.id,
    'Invitación aceptada',
    `${inv.email} (${inv.rol})`
  );
  return { email: inv.email, ...r };
}
