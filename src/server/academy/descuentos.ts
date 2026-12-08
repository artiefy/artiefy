import { and, desc, eq, inArray } from 'drizzle-orm';

import {
  type DescuentoAplicable,
  montoDescuento,
} from '~/lib/academy/descuentos';
import { db } from '~/server/db';
import {
  ACADEMY_DESCUENTO_ALCANCES,
  academyDescuentos,
  academyRolesSecundarios,
  academyUsers,
  academyUsuarioRoles,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Descuentos y becas de una academia (requisito 4.4). Por porcentaje o por
// valor, para un estudiante (individual, por convenio o por grupo familiar),
// con motivo. Todo descuento nace "pendiente" y no toca las cuotas hasta que
// lo aprueba una cuenta con permiso Finanzas (rol secundario). Si la academia
// todavía no le dio ese permiso a nadie, cualquier super-admin lo aprueba.

export type Descuento = typeof academyDescuentos.$inferSelect;

/** Descuentos aprobados de los estudiantes (userId → descuentos). */
export async function descuentosAprobados(
  academyId: number,
  userIds?: string[]
): Promise<Map<string, DescuentoAplicable[]>> {
  const mapa = new Map<string, DescuentoAplicable[]>();
  if (userIds && userIds.length === 0) return mapa;
  const filas = await db
    .select({
      userId: academyDescuentos.userId,
      tipo: academyDescuentos.tipo,
      valor: academyDescuentos.valor,
    })
    .from(academyDescuentos)
    .where(
      and(
        eq(academyDescuentos.academyId, academyId),
        eq(academyDescuentos.estado, 'aprobado'),
        userIds ? inArray(academyDescuentos.userId, userIds) : undefined
      )
    )
    // SQL pendiente: sin descuentos.
    .catch(() => []);
  for (const f of filas) {
    mapa.set(f.userId, [
      ...(mapa.get(f.userId) ?? []),
      { tipo: f.tipo, valor: f.valor },
    ]);
  }
  return mapa;
}

/** Valor neto del plan: valor del programa menos descuentos aprobados. */
export async function valorNeto(
  academyId: number,
  userId: string,
  valorPrograma: number
) {
  const aprobados =
    (await descuentosAprobados(academyId, [userId])).get(userId) ?? [];
  const descuento = montoDescuento(valorPrograma, aprobados);
  return { descuento, valorNeto: valorPrograma - descuento };
}

/** ¿La cuenta puede aprobar descuentos (permiso Finanzas)? */
export async function puedeAprobarDescuentos(
  academyId: number,
  userId: string
): Promise<boolean> {
  const finanzas = await db
    .select({
      userId: academyUsers.userId,
      permisos: academyRolesSecundarios.permisos,
    })
    .from(academyUsuarioRoles)
    .innerJoin(
      academyRolesSecundarios,
      eq(academyRolesSecundarios.id, academyUsuarioRoles.rolId)
    )
    .innerJoin(
      academyUsers,
      eq(academyUsers.id, academyUsuarioRoles.academyUserId)
    )
    .where(eq(academyRolesSecundarios.academyId, academyId))
    // Sin el SQL de roles secundarios nadie tiene Finanzas aparte.
    .catch(() => []);
  const quienes = finanzas
    .filter((f) => f.permisos.includes('finanzas'))
    .map((f) => f.userId);
  return quienes.length === 0 || quienes.includes(userId);
}

export async function listarDescuentos(academyId: number, userId?: string) {
  const filas = await db
    .select({
      descuento: academyDescuentos,
      nombre: academyUsers.name,
      email: academyUsers.email,
    })
    .from(academyDescuentos)
    .leftJoin(
      academyUsers,
      and(
        eq(academyUsers.userId, academyDescuentos.userId),
        eq(academyUsers.academyId, academyId)
      )
    )
    .where(
      and(
        eq(academyDescuentos.academyId, academyId),
        userId ? eq(academyDescuentos.userId, userId) : undefined
      )
    )
    .orderBy(desc(academyDescuentos.createdAt));

  // Nombres de quien creó y quien revisó.
  const ids = [
    ...new Set(
      filas.flatMap((f) =>
        [f.descuento.creadoPor, f.descuento.revisadoPor].filter(
          (x): x is string => !!x
        )
      )
    ),
  ];
  const cuentas = ids.length
    ? await db
        .select({ userId: academyUsers.userId, name: academyUsers.name })
        .from(academyUsers)
        .where(
          and(
            eq(academyUsers.academyId, academyId),
            inArray(academyUsers.userId, ids)
          )
        )
    : [];
  const nombreDe = (id: string | null) =>
    id ? (cuentas.find((c) => c.userId === id)?.name ?? 'Artiefy') : null;

  return filas.map(({ descuento: d, nombre, email }) => ({
    ...d,
    createdAt: d.createdAt.toISOString(),
    revisadoAt: d.revisadoAt?.toISOString() ?? null,
    estudiante: nombre ?? email ?? d.userId,
    creadoPorNombre: nombreDe(d.creadoPor),
    revisadoPorNombre: nombreDe(d.revisadoPor),
  }));
}

export async function crearDescuento(
  academyId: number,
  creadoPor: string,
  body: Record<string, unknown>
) {
  const userIds = Array.isArray(body.userIds)
    ? [
        ...new Set(
          body.userIds.filter((v): v is string => typeof v === 'string')
        ),
      ]
    : typeof body.userId === 'string'
      ? [body.userId]
      : [];
  if (userIds.length === 0) throw new ErrorAcademia('Elige el estudiante.');
  const validos = await db
    .select({ userId: academyUsers.userId })
    .from(academyUsers)
    .where(
      and(
        eq(academyUsers.academyId, academyId),
        eq(academyUsers.role, 'estudiante'),
        inArray(academyUsers.userId, userIds)
      )
    );
  if (validos.length !== userIds.length) {
    throw new ErrorAcademia('Algún estudiante no es de esta academia.');
  }

  const tipo: 'valor' | 'porcentaje' =
    body.tipo === 'valor' ? 'valor' : 'porcentaje';
  const valor = Number(body.valor);
  if (!Number.isInteger(valor) || valor <= 0) {
    throw new ErrorAcademia('Escribe el valor del descuento.');
  }
  if (tipo === 'porcentaje' && valor > 100) {
    throw new ErrorAcademia('El porcentaje va de 1 a 100.');
  }
  const motivo = typeof body.motivo === 'string' ? body.motivo.trim() : '';
  if (motivo.length < 3) throw new ErrorAcademia('Escribe el motivo.');
  const alcance =
    ACADEMY_DESCUENTO_ALCANCES.find((a) => a === body.alcance) ?? 'estudiante';
  const referencia =
    typeof body.referencia === 'string' && body.referencia.trim()
      ? body.referencia.trim().slice(0, 200)
      : null;
  if (alcance !== 'estudiante' && !referencia) {
    throw new ErrorAcademia(
      alcance === 'convenio'
        ? 'Escribe el nombre del convenio.'
        : 'Escribe el nombre del grupo familiar.'
    );
  }

  const nuevos = await db
    .insert(academyDescuentos)
    .values(
      userIds.map((userId) => ({
        academyId,
        userId,
        alcance,
        referencia,
        tipo,
        valor,
        motivo: motivo.slice(0, 1000),
        creadoPor,
      }))
    )
    .returning({ id: academyDescuentos.id });
  return nuevos.length;
}

async function descuentoDe(academyId: number, id: number) {
  const [d] = await db
    .select()
    .from(academyDescuentos)
    .where(
      and(
        eq(academyDescuentos.id, id),
        eq(academyDescuentos.academyId, academyId)
      )
    )
    .limit(1);
  if (!d) throw new ErrorAcademia('Descuento no encontrado', 404);
  return d;
}

/** Aprobar o rechazar (Finanzas) o anular (quien lo creó o Finanzas). */
export async function revisarDescuento(
  academyId: number,
  id: number,
  revisor: string,
  accion: unknown,
  nota: unknown
) {
  const d = await descuentoDe(academyId, id);
  const finanzas = await puedeAprobarDescuentos(academyId, revisor);
  const texto =
    typeof nota === 'string' && nota.trim() ? nota.trim().slice(0, 500) : null;

  let estado: Descuento['estado'];
  if (accion === 'aprobar' || accion === 'rechazar') {
    if (!finanzas) {
      throw new ErrorAcademia(
        'Solo una cuenta con permiso Finanzas puede aprobar o rechazar descuentos.',
        403
      );
    }
    if (d.estado !== 'pendiente') {
      throw new ErrorAcademia('Este descuento ya fue revisado.');
    }
    if (accion === 'rechazar' && !texto) {
      throw new ErrorAcademia('Escribe por qué se rechaza.');
    }
    estado = accion === 'aprobar' ? 'aprobado' : 'rechazado';
  } else if (accion === 'anular') {
    if (!finanzas && d.creadoPor !== revisor) {
      throw new ErrorAcademia('No puedes anular este descuento.', 403);
    }
    if (d.estado === 'anulado' || d.estado === 'rechazado') {
      throw new ErrorAcademia('Este descuento ya no está vigente.');
    }
    estado = 'anulado';
  } else {
    throw new ErrorAcademia('Acción inválida.');
  }

  await db
    .update(academyDescuentos)
    .set({
      estado,
      revisadoPor: revisor,
      revisadoAt: new Date(),
      notaRevision: texto,
    })
    .where(eq(academyDescuentos.id, id));
  return { estado, userId: d.userId };
}
