import { eq } from 'drizzle-orm';
import { db } from '~/server/db';
import { activities, lessons } from '~/server/db/schema';
import { isCourseOwnedByEducator } from '~/server/queries/educatorCourseAccess';
import { getApiSession } from '~/server/utils/apiAuth';

import 'server-only';

/**
 * Quién puede ver las entregas de una actividad: admin y super-admin siempre;
 * un educador solo si es instructor (o co-instructor) del curso de la
 * actividad. Estudiantes y cuentas sin rol, nunca.
 */
export async function autorizarEntregasDeActividad(
  activityId: number
): Promise<{ ok: true } | { ok: false; status: 400 | 401 | 403 | 404 }> {
  const session = await getApiSession();
  if (!session.userId) return { ok: false, status: 401 };
  if (session.role === 'admin' || session.role === 'super-admin') {
    return { ok: true };
  }
  if (session.role !== 'educador') return { ok: false, status: 403 };
  if (!Number.isInteger(activityId) || activityId <= 0) {
    return { ok: false, status: 400 };
  }

  const [fila] = await db
    .select({ courseId: lessons.courseId })
    .from(activities)
    .innerJoin(lessons, eq(lessons.id, activities.lessonsId))
    .where(eq(activities.id, activityId))
    .limit(1);
  if (!fila) return { ok: false, status: 404 };

  return (await isCourseOwnedByEducator(fila.courseId, session.userId))
    ? { ok: true }
    : { ok: false, status: 403 };
}
