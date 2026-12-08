import { and, desc, eq, isNull } from 'drizzle-orm';

import { db } from '~/server/db';
import { academyCierresNotas, academyNotasCambios } from '~/server/db/schema';

import { ErrorAcademia } from './academias';
import { registrarLog } from './logs';

import 'server-only';

// Cierre de notas por periodo (requisito 3.7). Con el curso cerrado, las
// notas se pueden seguir corrigiendo, pero cada cambio exige motivo y queda
// en la auditoría (academy_notas_cambios y el registro de actividad).

export interface CierreNotas {
  id: number;
  periodo: string | null;
  createdAt: string;
  cerradoPor: string;
}

/** Cierre vigente del curso (null si está abierto o falta el SQL). */
export async function cierreVigente(
  academyId: number,
  courseId: number
): Promise<CierreNotas | null> {
  const [fila] = await db
    .select({
      id: academyCierresNotas.id,
      periodo: academyCierresNotas.periodo,
      createdAt: academyCierresNotas.createdAt,
      cerradoPor: academyCierresNotas.cerradoPor,
    })
    .from(academyCierresNotas)
    .where(
      and(
        eq(academyCierresNotas.academyId, academyId),
        eq(academyCierresNotas.courseId, courseId),
        isNull(academyCierresNotas.reabiertoAt)
      )
    )
    .orderBy(desc(academyCierresNotas.createdAt))
    .limit(1)
    .catch(() => []);
  return fila ? { ...fila, createdAt: fila.createdAt.toISOString() } : null;
}

export async function cerrarNotas(
  academyId: number,
  courseId: number,
  actor: string,
  periodo: unknown
) {
  if (await cierreVigente(academyId, courseId)) {
    throw new ErrorAcademia('Las notas de este curso ya están cerradas.');
  }
  const texto =
    typeof periodo === 'string' && periodo.trim()
      ? periodo.trim().slice(0, 60)
      : null;
  await db.insert(academyCierresNotas).values({
    academyId,
    courseId,
    periodo: texto,
    cerradoPor: actor,
  });
  await registrarLog(
    academyId,
    'Notas cerradas',
    `Curso #${courseId}${texto ? ` · periodo ${texto}` : ''}`
  );
}

/** Reabrir (solo super-admin) exige motivo y queda en el registro. */
export async function reabrirNotas(
  academyId: number,
  courseId: number,
  actor: string,
  motivo: unknown
) {
  const cierre = await cierreVigente(academyId, courseId);
  if (!cierre)
    throw new ErrorAcademia('Las notas de este curso están abiertas.');
  const texto = typeof motivo === 'string' ? motivo.trim() : '';
  if (texto.length < 5) {
    throw new ErrorAcademia('Escribe el motivo para reabrir las notas.');
  }
  await db
    .update(academyCierresNotas)
    .set({
      reabiertoPor: actor,
      reabiertoAt: new Date(),
      motivoReapertura: texto.slice(0, 500),
    })
    .where(eq(academyCierresNotas.id, cierre.id));
  await registrarLog(
    academyId,
    'Notas reabiertas',
    `Curso #${courseId}: ${texto.slice(0, 200)}`
  );
}

/**
 * Con el curso cerrado, valida el motivo y guarda el cambio en la auditoría.
 * Devuelve false si el curso está abierto (no hay nada que auditar).
 */
export async function auditarCambioNota(
  academyId: number,
  courseId: number,
  cambio: {
    activityId: number;
    userId: string;
    anterior: number | null;
    nueva: number | null;
    motivo: unknown;
    por: string;
  }
): Promise<boolean> {
  const cierre = await cierreVigente(academyId, courseId);
  if (!cierre) {
    // Curso abierto: el cambio igual queda en el registro de actividad
    // (auditoría, 8.5), sin pedir motivo.
    if (cambio.anterior !== cambio.nueva) {
      await registrarLog(
        academyId,
        'Nota cambiada',
        `Curso #${courseId} · actividad #${cambio.activityId} · ${cambio.userId}: ${cambio.anterior ?? '—'} → ${cambio.nueva ?? '—'}`
      );
    }
    return false;
  }
  if (cambio.anterior === cambio.nueva) return true;
  const motivo = typeof cambio.motivo === 'string' ? cambio.motivo.trim() : '';
  if (motivo.length < 5) {
    throw new ErrorAcademia(
      'Las notas de este curso están cerradas: escribe el motivo del cambio.',
      409
    );
  }
  await db.insert(academyNotasCambios).values({
    academyId,
    courseId,
    activityId: cambio.activityId,
    userId: cambio.userId,
    notaAnterior: cambio.anterior,
    notaNueva: cambio.nueva,
    motivo: motivo.slice(0, 500),
    por: cambio.por,
  });
  await registrarLog(
    academyId,
    'Nota cambiada después del cierre',
    `Curso #${courseId} · actividad #${cambio.activityId} · ${cambio.userId}: ${cambio.anterior ?? '—'} → ${cambio.nueva ?? '—'} · ${motivo.slice(0, 200)}`
  );
  return true;
}
