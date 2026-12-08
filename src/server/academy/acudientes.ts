import { and, eq, sql } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyEstudianteDatos, academyUsers } from '~/server/db/schema';

import 'server-only';

// Acudientes (requisito 2.6). Un acudiente entra con su propia cuenta (rol
// 'acudiente') y ve solo a los estudiantes cuyo correo de acudiente es el
// suyo. Puede tener varios a cargo y los elige en un selector.

export async function estudiantesACargo(
  academyId: number,
  emailAcudiente: string
): Promise<{ userId: string; nombre: string; email: string }[]> {
  const correo = emailAcudiente.trim().toLowerCase();
  if (!correo) return [];
  const filas = await db
    .select({
      userId: academyUsers.userId,
      name: academyUsers.name,
      email: academyUsers.email,
    })
    .from(academyEstudianteDatos)
    .innerJoin(
      academyUsers,
      and(
        eq(academyUsers.userId, academyEstudianteDatos.userId),
        eq(academyUsers.academyId, academyId)
      )
    )
    .where(
      and(
        eq(academyEstudianteDatos.academyId, academyId),
        eq(academyUsers.role, 'estudiante'),
        sql`lower(trim(${academyEstudianteDatos.datos}->>'acudiente_email')) = ${correo}`
      )
    );
  return filas.map((f) => ({
    userId: f.userId,
    nombre: f.name ?? f.email,
    email: f.email,
  }));
}
