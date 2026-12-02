'use client';

import { useId, useState } from 'react';

import {
  ChevronRight,
  CircleCheck,
  Coins,
  Eye,
  Hammer,
  Lightbulb,
  Send,
} from 'lucide-react';

import { formatPlanRange } from '~/lib/projects/planDates';

import {
  PlanDeliveryDialog,
  type PlanDeliveryPanel,
} from './PlanDeliveryDialog';

import type { ShownStatus } from '~/lib/projects/projectPlan';
import type {
  PlanActivityView,
  PlanDeliveryView,
  ProjectPlanView,
} from '~/lib/projects/projectPlanView';

const STATUS_LABEL: Record<ShownStatus, string> = {
  pendiente: 'Pendiente',
  en_progreso: 'En progreso',
  completado: 'Completado',
  atrasado: 'Atrasado',
};

const STATUS_CLASS: Record<ShownStatus, string> = {
  pendiente: 'bg-white/[0.06] text-muted-foreground',
  en_progreso: 'bg-primary/15 text-primary',
  completado: 'bg-emerald-500/15 text-emerald-300',
  atrasado: 'bg-amber-500/15 text-amber-300',
};

const REVIEW_LABEL: Record<
  NonNullable<PlanDeliveryView['reviewStatus']>,
  string
> = {
  pendiente: 'En revisión',
  aprobada: 'Aprobada',
  rechazada: 'Le falta algo',
};

/** Chevron right before the label, pointing down once its item is open. */
const chevronClass = `
  size-4 shrink-0 text-muted-foreground transition-transform
  motion-reduce:transition-none
`;

const summaryClass = `
  flex cursor-pointer list-none items-start gap-3 rounded-[inherit]
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
  [&::-webkit-details-marker]:hidden
`;

const primaryButtonClass = `
  inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary
  px-4 text-sm font-semibold text-slate-950 transition-colors
  hover:bg-primary/90
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
`;

const secondaryButtonClass = `
  inline-flex h-9 items-center justify-center gap-2 rounded-lg px-3 text-sm
  font-medium text-muted-foreground transition-colors
  hover:bg-white/[0.06] hover:text-foreground
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
`;

export interface ProjectPlanActions {
  /** Opens the Coach on the activity to work on it. */
  onBuild: (activity: PlanActivityView) => void;
  /** Asks the Coach how to do the activity. */
  onHowTo: (activity: PlanActivityView) => void;
  /** Runs once a deliverable is saved, so the page reads the plan again. */
  onDelivered: () => void;
}

interface ActivityActions {
  onBuild: (activity: PlanActivityView) => void;
  onHowTo: (activity: PlanActivityView) => void;
  onDeliver: (activity: PlanActivityView) => void;
  onViewDelivery: (activity: PlanActivityView) => void;
}

interface ProjectPlanBoardProps {
  plan: ProjectPlanView;
  /** Only the person who works the project gets the action buttons. */
  actions?: ProjectPlanActions;
}

function StatusBadge({ status }: { status: ShownStatus }) {
  return (
    <span
      className={`
        inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-xs
        font-medium
        ${STATUS_CLASS[status]}
      `}
    >
      {STATUS_LABEL[status]}
    </span>
  );
}

/**
 * Objectives and activities of a project created by Artie. Each objective
 * shows its number, status, progress and dates; the current activity is
 * open and marked, and every activity has one highlighted button for the
 * step it is in.
 */
export function ProjectPlanBoard({ plan, actions }: ProjectPlanBoardProps) {
  const headingId = useId();
  const [panel, setPanel] = useState<PlanDeliveryPanel>(null);
  const activityActions: ActivityActions | undefined = actions
    ? {
        onBuild: actions.onBuild,
        onHowTo: actions.onHowTo,
        onDeliver: (activity) => setPanel({ mode: 'deliver', activity }),
        onViewDelivery: (activity) => setPanel({ mode: 'view', activity }),
      }
    : undefined;
  const completedObjectives = plan.objectives.filter(
    (objective) => objective.status === 'completado'
  ).length;

  return (
    <section aria-labelledby={headingId} className="space-y-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 id={headingId} className="text-lg font-semibold text-foreground">
          Objetivos y actividades
        </h3>
        <p className="text-sm text-muted-foreground">
          {completedObjectives} de {plan.objectives.length} objetivos
          completados
        </p>
      </div>

      <ol className="space-y-3">
        {plan.objectives.map((objective) => {
          const containsCurrent = objective.activities.some(
            (activity) => activity.id === plan.currentActivityId
          );
          const range = formatPlanRange(objective.startDate, objective.endDate);
          const isDone = objective.status === 'completado';

          return (
            <li key={objective.id}>
              <details
                open={containsCurrent || undefined}
                className="group/objective rounded-xl border border-border/50 bg-card/50"
              >
                <summary className={`${summaryClass} p-4`}>
                  <ChevronRight
                    aria-hidden="true"
                    className={`
                      ${chevronClass}
                      mt-1
                      group-open/objective:rotate-90
                    `}
                  />
                  <span
                    aria-hidden="true"
                    className={`
                      flex size-7 shrink-0 items-center justify-center
                      rounded-full text-xs font-semibold
                      ${
                        isDone
                          ? 'bg-emerald-500/15 text-emerald-300'
                          : 'bg-white/[0.06] text-foreground'
                      }
                    `}
                  >
                    {isDone ? (
                      <CircleCheck className="size-4" />
                    ) : (
                      objective.number
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        <span className="sr-only">
                          Objetivo {objective.number}:{' '}
                        </span>
                        {objective.title}
                      </span>
                      <StatusBadge status={objective.shownStatus} />
                      {objective.isFirstCharge ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/10 px-2 py-0.5 text-xs font-medium text-amber-300">
                          <Coins aria-hidden="true" className="size-3" />
                          Primer cobro
                        </span>
                      ) : null}
                    </span>
                    <span className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                      <span>
                        {objective.completedActivities} de{' '}
                        {objective.activities.length} actividades
                      </span>
                      {range ? <span>{range}</span> : null}
                    </span>
                  </span>
                </summary>

                <div className="space-y-3 border-t border-border/50 px-4 pt-3 pb-4">
                  {objective.expectedAchievement ? (
                    <p className="text-sm text-muted-foreground">
                      <span className="font-medium text-foreground">
                        Logro esperado:
                      </span>{' '}
                      {objective.expectedAchievement}
                    </p>
                  ) : null}

                  <ol className="space-y-2">
                    {objective.activities.map((activity) => (
                      <li key={activity.id}>
                        <ActivityItem
                          activity={activity}
                          isCurrent={activity.id === plan.currentActivityId}
                          actions={activityActions}
                        />
                      </li>
                    ))}
                  </ol>
                </div>
              </details>
            </li>
          );
        })}
      </ol>

      {actions ? (
        <PlanDeliveryDialog
          projectId={plan.projectId}
          panel={panel}
          onClose={() => setPanel(null)}
          onDelivered={actions.onDelivered}
        />
      ) : null}
    </section>
  );
}

function ActivityItem({
  activity,
  isCurrent,
  actions,
}: {
  activity: PlanActivityView;
  isCurrent: boolean;
  actions?: ActivityActions;
}) {
  const range = formatPlanRange(activity.startDate, activity.endDate);

  return (
    <details
      open={isCurrent || undefined}
      className={`
        group/activity rounded-lg border
        ${
          isCurrent
            ? 'border-primary/40 bg-primary/[0.04] shadow-[inset_3px_0_0_var(--color-primary)]'
            : 'border-border/40'
        }
      `}
    >
      <summary className={`${summaryClass} px-3 py-2.5`}>
        <ChevronRight
          aria-hidden="true"
          className={`
            ${chevronClass}
            mt-0.5
            group-open/activity:rotate-90
          `}
        />
        <span className="w-7 shrink-0 pt-px text-xs font-semibold text-primary/80 tabular-nums">
          {activity.number}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-sm text-foreground">
            {activity.title}
          </span>
          <span className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-muted-foreground">
            {isCurrent ? (
              <span className="font-medium text-primary">Actividad actual</span>
            ) : null}
            {range ? <span className="tabular-nums">{range}</span> : null}
          </span>
        </span>
        <StatusBadge status={activity.shownStatus} />
      </summary>

      <div className="space-y-4 px-3 pt-1 pb-4 sm:pl-[4.25rem]">
        {activity.description ? (
          <div>
            <h4 className="text-xs font-semibold text-foreground">
              Descripción
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-muted-foreground">
              {activity.description}
            </p>
          </div>
        ) : null}

        {activity.expectedResult ? (
          <div className="rounded-lg border border-primary/25 bg-primary/10 p-3">
            <h4 className="text-xs font-semibold text-primary">
              Resultado esperado
            </h4>
            <p className="mt-1 text-sm leading-relaxed text-foreground">
              {activity.expectedResult}
            </p>
          </div>
        ) : null}

        <div>
          <h4 className="text-xs font-semibold text-foreground">Entrega</h4>
          <DeliverySummary delivery={activity.delivery} />
        </div>

        {actions ? (
          <div className="flex flex-wrap items-center gap-2">
            {activity.primaryAction === 'ver_entrega' ? (
              <button
                type="button"
                onClick={() => actions.onViewDelivery(activity)}
                className={primaryButtonClass}
              >
                <Eye aria-hidden="true" className="size-4" />
                Ver entrega
              </button>
            ) : activity.primaryAction === 'entregar' ? (
              <button
                type="button"
                onClick={() => actions.onDeliver(activity)}
                className={primaryButtonClass}
              >
                <Send aria-hidden="true" className="size-4" />
                Entregar
              </button>
            ) : (
              <button
                type="button"
                onClick={() => actions.onBuild(activity)}
                className={primaryButtonClass}
              >
                <Hammer aria-hidden="true" className="size-4" />
                Construir
              </button>
            )}
            {activity.primaryAction !== 'ver_entrega' ? (
              <button
                type="button"
                onClick={() => actions.onHowTo(activity)}
                className={secondaryButtonClass}
              >
                <Lightbulb aria-hidden="true" className="size-4" />
                Cómo hacerlo
              </button>
            ) : null}
            {activity.primaryAction === 'construir' ? (
              <button
                type="button"
                onClick={() => actions.onDeliver(activity)}
                className={secondaryButtonClass}
              >
                Ya lo tengo, entregar
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </details>
  );
}

/** Only http(s) links are rendered as links; anything else stays text. */
function isWebUrl(value: string): boolean {
  try {
    const { protocol } = new URL(value);
    return protocol === 'https:' || protocol === 'http:';
  } catch {
    return false;
  }
}

function DeliverySummary({ delivery }: { delivery: PlanDeliveryView | null }) {
  if (!delivery) {
    return (
      <p className="mt-1 text-sm text-muted-foreground">
        Todavía no hay entrega.
      </p>
    );
  }

  return (
    <div className="mt-1 space-y-2 text-sm">
      {delivery.reviewStatus ? (
        <p
          className={
            delivery.reviewStatus === 'aprobada'
              ? 'font-medium text-emerald-300'
              : delivery.reviewStatus === 'rechazada'
                ? 'font-medium text-amber-300'
                : 'font-medium text-muted-foreground'
          }
        >
          {REVIEW_LABEL[delivery.reviewStatus]}
        </p>
      ) : null}
      {delivery.contentText ? (
        <p className="line-clamp-3 leading-relaxed whitespace-pre-line text-muted-foreground">
          {delivery.contentText}
        </p>
      ) : null}
      {delivery.linkUrl && isWebUrl(delivery.linkUrl) ? (
        <a
          href={delivery.linkUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="block truncate text-primary underline-offset-4 hover:underline"
        >
          {delivery.linkUrl}
        </a>
      ) : null}
      {delivery.fileName ? (
        <p className="truncate text-muted-foreground">{delivery.fileName}</p>
      ) : null}
      {delivery.feedback && delivery.reviewStatus !== 'aprobada' ? (
        <p className="rounded-lg bg-amber-500/10 p-2.5 leading-relaxed text-amber-100">
          {delivery.feedback}
        </p>
      ) : null}
    </div>
  );
}
