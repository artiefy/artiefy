/**
 * Rules of a project plan created by Artie: its structure, its schedule and
 * the status every objective and activity shows. Pure functions on
 * `YYYY-MM-DD` strings, shared by the API (which enforces them) and the UI
 * (which shows the same result), so both always agree.
 */

export type PlanItemStatus = 'pendiente' | 'en_progreso' | 'completado';
export type ShownStatus = PlanItemStatus | 'atrasado';

export const PLAN_MIN_OBJECTIVES = 2;
export const PLAN_MAX_OBJECTIVES = 4;
export const PLAN_MIN_ACTIVITIES = 3;
export const PLAN_MAX_ACTIVITIES = 6;
export const PLAN_DEFAULT_DAYS = 60;

const TITLE_WORDS = { min: 2, max: 5 };
const DESCRIPTION_WORDS = { min: 10, max: 15 };

/** Planned hours may exceed what the person said they have by this much. */
const CAPACITY_TOLERANCE = 1.25;

export interface PlanActivityInput {
  titulo: string;
  descripcion: string;
  resultado_esperado: string;
  /** Estimated hours of work; weights the activity in the schedule. */
  horas: number;
}

export interface PlanObjectiveInput {
  titulo: string;
  logro_esperado: string;
  es_cobro: boolean;
  actividades: PlanActivityInput[];
}

export interface PlanInput {
  titulo: string;
  descripcion: string;
  horas_semana?: number;
  objetivos: PlanObjectiveInput[];
}

const DAY_MS = 24 * 60 * 60 * 1000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const countWords = (value: string) =>
  value.trim().split(/\s+/u).filter(Boolean).length;

export const isIsoDate = (value: unknown): value is string =>
  typeof value === 'string' &&
  DATE_PATTERN.test(value) &&
  !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

const toUtcMs = (isoDate: string) => Date.parse(`${isoDate}T00:00:00Z`);

export const addDays = (isoDate: string, days: number) =>
  new Date(toUtcMs(isoDate) + days * DAY_MS).toISOString().slice(0, 10);

/** Days from `from` to `to` counting both ends (same day = 1). */
export const daysInclusive = (from: string, to: string) =>
  Math.round((toUtcMs(to) - toUtcMs(from)) / DAY_MS) + 1;

/** "1.2": objective number, then activity number inside that objective. */
export const activityNumber = (objectiveIndex: number, activityIndex: number) =>
  `${objectiveIndex + 1}.${activityIndex + 1}`;

/**
 * Everything that keeps a plan from being saved, written for Artie so it can
 * redo the plan. An empty list means the plan is valid.
 */
export function validatePlan(plan: PlanInput): string[] {
  const issues: string[] = [];
  const objectives = plan.objetivos;

  const titleWords = countWords(plan.titulo);
  if (titleWords < TITLE_WORDS.min || titleWords > TITLE_WORDS.max) {
    issues.push(
      `El título del proyecto debe tener de ${TITLE_WORDS.min} a ${TITLE_WORDS.max} palabras (tiene ${titleWords}).`
    );
  }
  const descriptionWords = countWords(plan.descripcion);
  if (
    descriptionWords < DESCRIPTION_WORDS.min ||
    descriptionWords > DESCRIPTION_WORDS.max
  ) {
    issues.push(
      `La descripción del proyecto debe tener de ${DESCRIPTION_WORDS.min} a ${DESCRIPTION_WORDS.max} palabras (tiene ${descriptionWords}).`
    );
  }

  if (
    objectives.length < PLAN_MIN_OBJECTIVES ||
    objectives.length > PLAN_MAX_OBJECTIVES
  ) {
    issues.push(
      `El plan debe tener de ${PLAN_MIN_OBJECTIVES} a ${PLAN_MAX_OBJECTIVES} objetivos (lo ideal son 3); tiene ${objectives.length}.`
    );
  }

  objectives.forEach((objective, objectiveIndex) => {
    const label = `El objetivo ${objectiveIndex + 1}`;
    const count = objective.actividades.length;
    if (count < PLAN_MIN_ACTIVITIES || count > PLAN_MAX_ACTIVITIES) {
      issues.push(
        `${label} debe tener de ${PLAN_MIN_ACTIVITIES} a ${PLAN_MAX_ACTIVITIES} actividades; tiene ${count}.`
      );
    }
    if (!objective.logro_esperado.trim()) {
      issues.push(`${label} no tiene logro esperado.`);
    }
    objective.actividades.forEach((activity, activityIndex) => {
      const number = activityNumber(objectiveIndex, activityIndex);
      if (!activity.descripcion.trim()) {
        issues.push(`La actividad ${number} no tiene descripción.`);
      }
      if (!activity.resultado_esperado.trim()) {
        issues.push(`La actividad ${number} no tiene resultado esperado.`);
      }
      if (!(activity.horas > 0)) {
        issues.push(`La actividad ${number} no tiene horas estimadas.`);
      }
    });
  });

  const chargeIndexes = objectives.flatMap((objective, index) =>
    objective.es_cobro ? [index] : []
  );
  const lastIndex = objectives.length - 1;
  if (lastIndex >= 0 && !objectives[lastIndex]?.es_cobro) {
    issues.push('El último objetivo debe terminar en el primer cobro.');
  }
  if (chargeIndexes.some((index) => index !== lastIndex)) {
    issues.push('Solo el último objetivo puede ser el del primer cobro.');
  }

  return issues;
}

/**
 * Planned hours against the time the person has, when they said how many
 * hours a week they can give. Returns an issue for Artie, or null.
 */
export function capacityIssue(
  plan: PlanInput,
  startDate: string,
  endDate: string
): string | null {
  const perWeek = plan.horas_semana;
  if (!perWeek || perWeek <= 0) return null;

  const planned = plan.objetivos
    .flatMap((objective) => objective.actividades)
    .reduce((total, activity) => total + Math.max(activity.horas, 0), 0);
  const available = (perWeek * daysInclusive(startDate, endDate)) / 7;
  if (planned <= available * CAPACITY_TOLERANCE) return null;

  return `Las actividades suman ${Math.round(planned)} horas y la persona tiene unas ${Math.round(available)} horas hasta la fecha fin (${perWeek} por semana). Reduce actividades u horas.`;
}

export interface ScheduledRange {
  startDate: string;
  endDate: string;
}

export interface PlanSchedule {
  /** Same shape as the plan: one range per activity, per objective. */
  activities: ScheduledRange[][];
  objectives: ScheduledRange[];
}

/**
 * Lays the activities out in order between `startDate` and `endDate`. Each
 * activity gets a share of the days proportional to its estimated hours, so
 * bars are as long as the work, and every activity gets at least one day.
 */
export function buildSchedule(
  plan: Pick<PlanInput, 'objetivos'>,
  startDate: string,
  endDate: string
): PlanSchedule {
  const flat = plan.objetivos.flatMap((objective) =>
    objective.actividades.map((activity) => Math.max(activity.horas, 0))
  );
  const totalDays = Math.max(daysInclusive(startDate, endDate), 1);
  const totalWeight = flat.reduce((sum, hours) => sum + hours, 0);
  const weights =
    totalWeight > 0 ? flat : flat.map(() => 1 / Math.max(flat.length, 1));
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0) || 1;

  const ranges: ScheduledRange[] = [];
  let used = 0;
  let cumulative = 0;
  weights.forEach((weight, index) => {
    cumulative += weight;
    const remaining = weights.length - index - 1;
    // Leave at least one day for every activity still to come.
    const boundary = Math.min(
      Math.max(Math.round((totalDays * cumulative) / weightSum), used + 1),
      Math.max(totalDays - remaining, used + 1)
    );
    const first = Math.min(used, totalDays - 1);
    const last = Math.min(boundary, totalDays) - 1;
    ranges.push({
      startDate: addDays(startDate, first),
      endDate: addDays(startDate, Math.max(last, first)),
    });
    used = boundary;
  });

  let cursor = 0;
  const activities = plan.objetivos.map((objective) => {
    const slice = ranges.slice(cursor, cursor + objective.actividades.length);
    cursor += objective.actividades.length;
    return slice;
  });
  const objectives = activities.map((slice) => ({
    startDate: slice[0]?.startDate ?? startDate,
    endDate: slice.at(-1)?.endDate ?? endDate,
  }));

  return { activities, objectives };
}

/** Start and end of a new project; "Sin fecha" gets the default 60 days. */
export function resolveProjectWindow(
  today: string,
  requestedStart?: string,
  requestedEnd?: string
): ScheduledRange {
  const startDate =
    requestedStart && isIsoDate(requestedStart) && requestedStart >= today
      ? requestedStart
      : today;
  const endDate =
    requestedEnd && isIsoDate(requestedEnd) && requestedEnd > startDate
      ? requestedEnd
      : addDays(startDate, PLAN_DEFAULT_DAYS - 1);
  return { startDate, endDate };
}

/** A new plan starts on activity 1.1; everything else waits. */
export const initialStatus = (
  objectiveIndex: number,
  activityIndex = 0
): PlanItemStatus =>
  objectiveIndex === 0 && activityIndex === 0 ? 'en_progreso' : 'pendiente';

/**
 * What the person sees: a completed item stays completed, an unfinished one
 * whose end date already passed is "atrasado", anything else keeps its
 * stored status.
 */
export function shownStatus(
  stored: PlanItemStatus | null | undefined,
  endDate: string | null | undefined,
  today: string
): ShownStatus {
  if (stored === 'completado') return 'completado';
  if (endDate && isIsoDate(endDate) && endDate < today) return 'atrasado';
  return stored ?? 'pendiente';
}

/** Review state of an activity's deliverable, as saved with it. */
export type DeliveryReviewStatus = 'pendiente' | 'aprobada' | 'rechazada';

/** The one highlighted button an activity shows at each moment. */
export type PlanPrimaryAction = 'construir' | 'entregar' | 'ver_entrega';

/**
 * "Construir" while there is nothing to hand in, "Entregar" once there is a
 * result (a deliverable waiting for review or sent back by the Coach), and
 * "Ver entrega" when the activity is completed.
 */
export function primaryActionFor(
  status: PlanItemStatus | null | undefined,
  deliveryReview: DeliveryReviewStatus | null | undefined
): PlanPrimaryAction {
  if (status === 'completado') return 'ver_entrega';
  return deliveryReview ? 'entregar' : 'construir';
}

export interface PlanProgressItem {
  id: number;
  status: PlanItemStatus | null;
}

export interface PlanProgressObjective extends PlanProgressItem {
  activities: PlanProgressItem[];
}

export interface PlanAdvance {
  /** Objectives whose status must change, with the new status. */
  objectives: { id: number; status: PlanItemStatus }[];
  /** Activities whose status must change, with the new status. */
  activities: { id: number; status: PlanItemStatus }[];
}

/**
 * After an activity is completed: an objective is completed only when all
 * its activities are, the next objective starts, and the first unfinished
 * activity of the current objective is put in progress.
 */
export function advancePlan(objectives: PlanProgressObjective[]): PlanAdvance {
  const changes: PlanAdvance = { objectives: [], activities: [] };
  let opened = false;

  for (const objective of objectives) {
    const allDone =
      objective.activities.length > 0 &&
      objective.activities.every(
        (activity) => activity.status === 'completado'
      );

    if (allDone) {
      if (objective.status !== 'completado') {
        changes.objectives.push({ id: objective.id, status: 'completado' });
      }
      continue;
    }
    if (opened) continue;

    // The first unfinished objective is the current one.
    opened = true;
    if (objective.status !== 'en_progreso') {
      changes.objectives.push({ id: objective.id, status: 'en_progreso' });
    }
    const hasCurrent = objective.activities.some(
      (activity) => activity.status === 'en_progreso'
    );
    const next = objective.activities.find(
      (activity) => activity.status !== 'completado'
    );
    if (!hasCurrent && next) {
      changes.activities.push({ id: next.id, status: 'en_progreso' });
    }
  }

  return changes;
}
