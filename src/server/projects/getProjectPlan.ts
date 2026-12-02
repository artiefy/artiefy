import { formatInTimeZone } from 'date-fns-tz';
import { and, asc, eq, inArray } from 'drizzle-orm';

import {
  activityNumber,
  type DeliveryReviewStatus,
  type PlanItemStatus,
  primaryActionFor,
  shownStatus,
} from '~/lib/projects/projectPlan';
import { db } from '~/server/db';
import {
  projectActivities,
  projectActivityDeliveries,
  specificObjectives,
} from '~/server/db/schema';
import { withRetry } from '~/server/db/withRetry';

import type {
  PlanActivityView,
  PlanDeliveryView,
  ProjectPlanView,
} from '~/lib/projects/projectPlanView';

const TIMEZONE = 'America/Bogota';

const toIsoDate = (value: unknown): string | null => {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/u.test(value)) {
    return value.slice(0, 10);
  }
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  return null;
};

const toStatus = (value: string | null): PlanItemStatus =>
  value === 'en_progreso' || value === 'completado' ? value : 'pendiente';

const toReview = (value: string | null): DeliveryReviewStatus | null =>
  value === 'pendiente' || value === 'aprobada' || value === 'rechazada'
    ? value
    : null;

/**
 * The plan of a project created by Artie, or null for a project made with
 * the wizard (its objectives carry no status). Deliverables are the
 * owner's: a user project is worked by the person who created it. They hold
 * the owner's own work and the Coach review, so they are read only when
 * `canSeeDeliveries` says the viewer may see them (asked only for a plan).
 */
export async function getProjectPlan(
  projectId: number,
  ownerId: string,
  canSeeDeliveries: () => Promise<boolean>
): Promise<ProjectPlanView | null> {
  const objectives = await withRetry(() =>
    db
      .select()
      .from(specificObjectives)
      .where(eq(specificObjectives.projectId, projectId))
      .orderBy(asc(specificObjectives.position), asc(specificObjectives.id))
  );
  if (
    objectives.length === 0 ||
    objectives.every((objective) => objective.status === null)
  ) {
    return null;
  }

  const activities = await withRetry(() =>
    db
      .select()
      .from(projectActivities)
      .where(eq(projectActivities.projectId, projectId))
      .orderBy(asc(projectActivities.position), asc(projectActivities.id))
  );
  const activityIds = activities.map((activity) => activity.id);
  const deliveries =
    activityIds.length > 0 && (await canSeeDeliveries())
      ? await withRetry(() =>
          db
            .select()
            .from(projectActivityDeliveries)
            .where(
              and(
                inArray(projectActivityDeliveries.activityId, activityIds),
                eq(projectActivityDeliveries.userId, ownerId)
              )
            )
        )
      : [];
  const deliveryByActivity = new Map(
    deliveries.map((delivery) => [delivery.activityId, delivery])
  );

  const today = formatInTimeZone(new Date(), TIMEZONE, 'yyyy-MM-dd');

  const objectiveViews = objectives.map((objective, objectiveIndex) => {
    const own = activities.filter(
      (activity) => activity.objectiveId === objective.id
    );
    const activityViews = own.map((activity, activityIndex) => {
      const status = toStatus(activity.status);
      const endDate = toIsoDate(activity.endDate);
      const delivery = deliveryByActivity.get(activity.id);
      const review = toReview(delivery?.reviewStatus ?? null);

      const deliveryView: PlanDeliveryView | null = delivery
        ? {
            source: delivery.source ?? null,
            reviewStatus: review,
            contentText: delivery.contentText ?? delivery.comentario ?? null,
            linkUrl: delivery.linkUrl ?? delivery.entregaUrl ?? null,
            fileName:
              delivery.documentName ??
              delivery.imageName ??
              delivery.videoName ??
              delivery.compressedFileName ??
              null,
            feedback: delivery.feedback ?? null,
            submittedAt: delivery.entregadoAt
              ? delivery.entregadoAt.toISOString()
              : null,
          }
        : null;

      const view: PlanActivityView = {
        id: activity.id,
        number: activityNumber(objectiveIndex, activityIndex),
        title: activity.title ?? activity.description,
        description: activity.title ? activity.description : '',
        expectedResult: activity.expectedResult ?? '',
        startDate: toIsoDate(activity.startDate),
        endDate,
        status,
        shownStatus: shownStatus(status, endDate, today),
        primaryAction: primaryActionFor(status, review),
        delivery: deliveryView,
      };
      return view;
    });

    const status = toStatus(objective.status);
    const endDate = toIsoDate(objective.endDate);
    return {
      id: objective.id,
      number: objectiveIndex + 1,
      title: objective.title ?? objective.description,
      expectedAchievement: objective.expectedAchievement ?? '',
      startDate: toIsoDate(objective.startDate),
      endDate,
      status,
      shownStatus: shownStatus(status, endDate, today),
      isFirstCharge: objective.isFirstCharge,
      completedActivities: activityViews.filter(
        (activity) => activity.status === 'completado'
      ).length,
      activities: activityViews,
    };
  });

  const allActivities = objectiveViews.flatMap(
    (objective) => objective.activities
  );
  const current =
    allActivities.find((activity) => activity.status === 'en_progreso') ??
    allActivities.find((activity) => activity.status !== 'completado');

  return {
    projectId,
    today,
    currentActivityId: current?.id ?? null,
    objectives: objectiveViews,
  };
}
