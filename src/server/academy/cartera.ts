import { and, asc, eq, ne } from 'drizzle-orm';

import { db } from '~/server/db';
import {
  academyEstudianteDatos,
  academyPagos,
  academyUsers,
} from '~/server/db/schema';

import { ErrorAcademia } from './academias';

import 'server-only';

// Cartera de un estudiante de la academia (como la cartera de Builders en
// Artiefy): valor del programa y número de cuotas (en sus datos de la lista
// de estudiantes) y sus pagos registrados en Finanzas (sin los anulados).

export async function carteraEstudiante(academyId: number, userId: string) {
  const [cuenta] = await db
    .select({
      name: academyUsers.name,
      email: academyUsers.email,
      datos: academyEstudianteDatos.datos,
    })
    .from(academyUsers)
    .leftJoin(
      academyEstudianteDatos,
      and(
        eq(academyEstudianteDatos.userId, academyUsers.userId),
        eq(academyEstudianteDatos.academyId, academyId)
      )
    )
    .where(
      and(
        eq(academyUsers.academyId, academyId),
        eq(academyUsers.userId, userId)
      )
    )
    .limit(1);
  if (!cuenta) throw new ErrorAcademia('Estudiante no encontrado', 404);

  const pagos = await db
    .select({
      id: academyPagos.id,
      concepto: academyPagos.concepto,
      monto: academyPagos.monto,
      fecha: academyPagos.fecha,
      metodo: academyPagos.metodo,
      estado: academyPagos.estado,
    })
    .from(academyPagos)
    .where(
      and(
        eq(academyPagos.academyId, academyId),
        eq(academyPagos.userId, userId),
        ne(academyPagos.estado, 'anulado')
      )
    )
    .orderBy(asc(academyPagos.fecha))
    .catch(() => []);

  const datos = (cuenta.datos ?? {}) as Record<string, unknown>;
  const dato = (k: string) =>
    typeof datos[k] === 'string' ? (datos[k] as string) : null;
  return {
    estudiante: {
      userId,
      nombre: cuenta.name ?? cuenta.email,
      email: cuenta.email,
      documento: dato('numero_documento'),
      telefono: dato('telefono'),
      direccion: dato('direccion'),
      ciudad: dato('ciudad'),
      programa: dato('programa_texto'),
      fechaInicio: dato('fecha_inicio'),
      estado: dato('estado'),
      cartera: dato('cartera'),
    },
    valorPrograma: Number(dato('valor_programa') ?? 0) || 0,
    numeroCuotas: Number(dato('numero_cuotas') ?? 12) || 12,
    pagos,
  };
}

export type CarteraEstudiante = Awaited<ReturnType<typeof carteraEstudiante>>;
