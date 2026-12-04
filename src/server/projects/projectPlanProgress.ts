import { Pool } from '@neondatabase/serverless';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { drizzle } from 'drizzle-orm/neon-serverless';

import { env } from '~/env';
import { advancePlan, type PlanItemStatus } from '~/lib/projects/projectPlan';
import * as schema from '~/server/db/schema';

const toStatus = (value: string | null): PlanItemStatus | null =>
  value === 'pendiente' || value === 'en_progreso' || value === 'completado'
    ? value
    : null;

/**
 * Records an approved deliverable of a project created by Artie and moves
 * the plan forward (S7, S8): the deliverable is marked approved, the Coach
 * review is saved in the activity chat, the activity is completed, its
 * objective is completed once every activity is, the next objective starts
 * and its first open activity is put in progress. Nothing changes when a
 * newer delivery replaced the reviewed one. One transaction, so the
 * deliverable is never approved without the activity being completed, and
 * two approvals at once cannot leave the plan half advanced.
 */
export async function approveDeliveryAndAdvance({
  projectId,
  activityId,
  userId,
  feedback,
  deliveredAt,
}: {
  projectId: number;
  activityId: number;
  userId: string;
  feedback: string;
  deliveredAt: Date;
}): Promise<void> {
  const pool = new Pool({ connectionString: env.POSTGRES_URL });
  const tx = drizzle({ client: pool, schema });
  const now = new Date();

  try {
    await tx.transaction(async (trx) => {
      const approved = await trx
        .update(schema.projectActivityDeliveries)
        .set({
          reviewStatus: 'aprobada',
          aprobado: true,
          aprobadoAt: now,
          reviewedAt: now,
          feedback,
          updatedAt: now,
        })
        .where(
          and(
            eq(schema.projectActivityDeliveries.activityId, activityId),
            eq(schema.projectActivityDeliveries.userId, userId),
            eq(schema.projectActivityDeliveries.entregadoAt, deliveredAt),
            eq(schema.projectActivityDeliveries.reviewStatus, 'pendiente')
          )
        )
        .returning({ id: schema.projectActivityDeliveries.id });
      if (approved.length === 0) return;

      await trx.insert(schema.projectActivityMessages).values({
        projectId,
        activityId,
        userId,
        kind: 'revision',
        content: feedback,
      });

      await trx
        .update(schema.projectActivities)
        .set({ status: 'completado', completedAt: now })
        .where(
          and(
            eq(schema.projectActivities.id, activityId),
            eq(schema.projectActivities.projectId, projectId)
          )
        );

      const objectives = await trx
        .select({
          id: schema.specificObjectives.id,
          status: schema.specificObjectives.status,
        })
        .from(schema.specificObjectives)
        .where(eq(schema.specificObjectives.projectId, projectId))
        .orderBy(
          asc(schema.specificObjectives.position),
          asc(schema.specificObjectives.id)
        );
      const activities = await trx
        .select({
          id: schema.projectActivities.id,
          objectiveId: schema.projectActivities.objectiveId,
          status: schema.projectActivities.status,
        })
        .from(schema.projectActivities)
        .where(eq(schema.projectActivities.projectId, projectId))
        .orderBy(
          asc(schema.projectActivities.position),
          asc(schema.projectActivities.id)
        );

      const changes = advancePlan(
        objectives.map((objective) => ({
          id: objective.id,
          status: toStatus(objective.status),
          activities: activities
            .filter((activity) => activity.objectiveId === objective.id)
            .map((activity) => ({
              id: activity.id,
              status: toStatus(activity.status),
            })),
        }))
      );

      for (const status of ['completado', 'en_progreso'] as const) {
        const objectiveIds = changes.objectives
          .filter((change) => change.status === status)
          .map((change) => change.id);
        if (objectiveIds.length > 0) {
          await trx
            .update(schema.specificObjectives)
            .set({ status })
            .where(inArray(schema.specificObjectives.id, objectiveIds));
        }
        const activityIds = changes.activities
          .filter((change) => change.status === status)
          .map((change) => change.id);
        if (activityIds.length > 0) {
          await trx
            .update(schema.projectActivities)
            .set({ status })
            .where(inArray(schema.projectActivities.id, activityIds));
        }
      }
    });
  } finally {
    await pool.end();
  }
}
