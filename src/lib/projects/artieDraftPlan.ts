import {
  buildSchedule,
  capacityIssue,
  type PlanInput,
  resolveProjectWindow,
  type ScheduledRange,
  validatePlan,
} from '~/lib/projects/projectPlan';

import type { ArtieProjectDraft } from '~/lib/agents/artieActions';

/** The plan rules read the draft Artie wrote through this shape. */
export const draftToPlanInput = (draft: ArtieProjectDraft): PlanInput => ({
  titulo: draft.titulo,
  descripcion: draft.descripcion ?? '',
  horas_semana: draft.horas_semana,
  objetivos: draft.objetivos.map((objective) => ({
    titulo: objective.titulo,
    logro_esperado: objective.logro_esperado,
    es_cobro: Boolean(objective.es_cobro),
    actividades: objective.actividades.map((activity) => ({
      titulo: activity.titulo,
      descripcion: activity.descripcion,
      resultado_esperado: activity.resultado_esperado,
      horas: activity.horas ?? 0,
    })),
  })),
});

export interface ArtieDraftCheck {
  plan: PlanInput;
  window: ScheduledRange;
  /** Empty when the draft can be saved as it is. */
  issues: string[];
}

/**
 * Checks a drafted project against the structure rules and the time the
 * person has, as of `today` (YYYY-MM-DD). The chat route uses it to send a
 * broken plan back to Artie; the creation endpoint, to refuse saving one.
 */
export function checkArtieDraft(
  draft: ArtieProjectDraft,
  today: string
): ArtieDraftCheck {
  const window = resolveProjectWindow(
    today,
    draft.fecha_inicio,
    draft.fecha_fin
  );
  const plan = draftToPlanInput(draft);
  const issues = validatePlan(plan);
  const capacity = capacityIssue(plan, window.startDate, window.endDate);
  if (capacity) issues.push(capacity);
  return { plan, window, issues };
}

/**
 * The draft with the dates it will be saved with: the project window and
 * every objective's and activity's range from `buildSchedule`. The chat
 * route stamps them, so the card shows the same schedule the project page
 * will, and the browser never has to read the clock.
 */
export function scheduleArtieDraft(
  draft: ArtieProjectDraft,
  today: string
): ArtieProjectDraft {
  const { plan, window } = checkArtieDraft(draft, today);
  const schedule = buildSchedule(plan, window.startDate, window.endDate);
  return {
    ...draft,
    fecha_inicio: window.startDate,
    fecha_fin: window.endDate,
    objetivos: draft.objetivos.map((objective, objectiveIndex) => ({
      ...objective,
      fecha_inicio: schedule.objectives[objectiveIndex]?.startDate,
      fecha_fin: schedule.objectives[objectiveIndex]?.endDate,
      actividades: objective.actividades.map((activity, activityIndex) => {
        const range = schedule.activities[objectiveIndex]?.[activityIndex];
        return {
          ...activity,
          fecha_inicio: range?.startDate,
          fecha_fin: range?.endDate,
        };
      }),
    })),
  };
}
