'use client';

import {
  DragDropContext,
  Draggable,
  Droppable,
  type DropResult,
} from '@hello-pangea/dnd';
import { Eye, Send } from 'lucide-react';
import { useState } from 'react';
import { formatPlanRange } from '~/lib/projects/planDates';
import type { ShownStatus } from '~/lib/projects/projectPlan';
import type {
  PlanActivityView,
  ProjectPlanView,
} from '~/lib/projects/projectPlanView';
import {
  PlanDeliveryDialog,
  type PlanDeliveryPanel,
} from './PlanDeliveryDialog';
import type { ProjectPlanActions } from './ProjectPlanBoard';

const COLUMNS: { status: ShownStatus; label: string; dot: string }[] = [
  { status: 'completado', label: 'Completado', dot: 'bg-emerald-400' },
  { status: 'en_progreso', label: 'En progreso', dot: 'bg-primary' },
  { status: 'pendiente', label: 'Pendiente', dot: 'bg-muted-foreground/60' },
  { status: 'atrasado', label: 'Atrasado', dot: 'bg-amber-400' },
];

const REVIEW_LABEL = {
  pendiente: 'En revisión',
  aprobada: 'Aprobada',
  rechazada: 'Le falta algo',
} as const;

const cardActionClass = `
  inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-2.5
  text-xs font-medium text-muted-foreground transition-colors
  hover:bg-white/[0.06] hover:text-foreground
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
`;

interface KanbanActivity extends PlanActivityView {
  objectiveTitle: string;
}

interface ProjectPlanKanbanProps {
  plan: ProjectPlanView;
  /** Absent for visitors: the board is read-only and cannot be dragged. */
  actions?: ProjectPlanActions;
}

/**
 * The plan's activities by status. The columns only show the status: it
 * changes through deliveries (and "Atrasado" through the date), so dragging a
 * card to Completado opens Entregar instead of moving it, and a card dropped
 * anywhere else goes back to its column.
 */
export function ProjectPlanKanban({ plan, actions }: ProjectPlanKanbanProps) {
  const [panel, setPanel] = useState<PlanDeliveryPanel>(null);

  const activities: KanbanActivity[] = plan.objectives.flatMap((objective) =>
    objective.activities.map((activity) => ({
      ...activity,
      objectiveTitle: objective.title,
    }))
  );
  const byId = new Map(activities.map((activity) => [activity.id, activity]));

  const openDelivery = (activity: PlanActivityView) =>
    setPanel({
      mode: activity.shownStatus === 'completado' ? 'view' : 'deliver',
      activity,
    });

  const handleDragEnd = (result: DropResult) => {
    if (result.reason !== 'DROP') return;
    if (result.destination?.droppableId !== 'completado') return;
    const activity = byId.get(Number(result.draggableId));
    if (!activity || activity.shownStatus === 'completado') return;
    setPanel({ mode: 'deliver', activity });
  };

  const board = (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {COLUMNS.map((column) => {
        const items = activities.filter(
          (activity) => activity.shownStatus === column.status
        );
        const headingId = `kanban-${plan.projectId}-${column.status}`;
        const cards = items.map((activity, index) => (
          <KanbanCard
            key={activity.id}
            activity={activity}
            index={index}
            draggable={Boolean(actions)}
            onOpen={actions ? () => openDelivery(activity) : undefined}
          />
        ));

        return (
          <section
            key={column.status}
            aria-labelledby={headingId}
            className="flex min-h-40 flex-col rounded-xl border border-border/50 bg-white/[0.02] p-3"
          >
            <h4
              id={headingId}
              className="mb-3 flex items-center gap-2 text-sm font-semibold text-foreground"
            >
              <span
                aria-hidden="true"
                className={`size-2.5 rounded-full ${column.dot}`}
              />
              {column.label}
              <span className="ml-auto rounded-md bg-white/[0.06] px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
                {items.length}
              </span>
            </h4>
            {actions ? (
              <Droppable droppableId={column.status}>
                {(provided, snapshot) => (
                  <ul
                    ref={provided.innerRef}
                    {...provided.droppableProps}
                    className={`flex flex-1 flex-col gap-2 rounded-lg transition-colors ${
                      snapshot?.isDraggingOver && column.status === 'completado'
                        ? 'bg-emerald-500/10 outline-1 outline-emerald-400/40 outline-dashed'
                        : ''
                    }`}
                  >
                    {cards}
                    {provided.placeholder}
                  </ul>
                )}
              </Droppable>
            ) : (
              <ul className="flex flex-1 flex-col gap-2">{cards}</ul>
            )}
            {items.length === 0 ? (
              <p className="text-xs text-muted-foreground">Sin actividades.</p>
            ) : null}
          </section>
        );
      })}
    </div>
  );

  return (
    <div className="space-y-3">
      {actions ? (
        <p className="text-xs text-muted-foreground">
          Arrastra una actividad a Completado para entregarla. El estado cambia
          cuando el Coach aprueba la entrega.
        </p>
      ) : null}
      {actions ? (
        <DragDropContext onDragEnd={handleDragEnd}>{board}</DragDropContext>
      ) : (
        board
      )}
      {actions ? (
        <PlanDeliveryDialog
          projectId={plan.projectId}
          panel={panel}
          onClose={() => setPanel(null)}
          onDelivered={actions.onDelivered}
        />
      ) : null}
    </div>
  );
}

function KanbanCard({
  activity,
  index,
  draggable,
  onOpen,
}: {
  activity: KanbanActivity;
  index: number;
  draggable: boolean;
  onOpen?: () => void;
}) {
  const range = formatPlanRange(activity.startDate, activity.endDate);
  const review = activity.delivery?.reviewStatus;
  const isDone = activity.shownStatus === 'completado';

  const details = (
    <>
      <p className="flex items-start gap-1.5 text-sm font-medium text-foreground">
        <span className="shrink-0 font-semibold text-primary tabular-nums">
          {activity.number}
        </span>
        <span className="min-w-0">{activity.title}</span>
      </p>
      <p className="mt-1 truncate text-[11px] text-muted-foreground">
        {activity.objectiveTitle}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-muted-foreground">
        {range ? <span className="tabular-nums">{range}</span> : null}
        {review && !isDone ? (
          <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 font-medium">
            {REVIEW_LABEL[review]}
          </span>
        ) : null}
      </div>
    </>
  );

  const action = onOpen ? (
    <button
      type="button"
      onClick={onOpen}
      className={`${cardActionClass} mt-2`}
    >
      {isDone ? (
        <>
          <Eye aria-hidden="true" className="size-3.5" />
          Ver entrega
        </>
      ) : (
        <>
          <Send aria-hidden="true" className="size-3.5" />
          Entregar
        </>
      )}
    </button>
  ) : null;

  const cardClass = 'rounded-lg border border-border/50 bg-card p-3 shadow-sm';

  if (!draggable) {
    return (
      <li className={cardClass}>
        {details}
        {action}
      </li>
    );
  }

  return (
    <Draggable draggableId={String(activity.id)} index={index}>
      {(provided, snapshot) => (
        <li
          ref={provided.innerRef}
          {...provided.draggableProps}
          className={`${cardClass} ${
            snapshot?.isDragging ? 'ring-2 ring-primary/50' : ''
          }`}
        >
          {/* Only the details are the drag handle, so the action button is
              not nested inside another interactive element. */}
          <div
            {...provided.dragHandleProps}
            aria-roledescription="Actividad arrastrable"
            className="-m-1 cursor-grab rounded-md p-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary active:cursor-grabbing"
          >
            {details}
          </div>
          {action}
        </li>
      )}
    </Draggable>
  );
}
