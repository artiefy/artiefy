'use client';

import Link from 'next/link';

import {
  ArrowRight,
  CircleCheck,
  Coins,
  FolderPlus,
  Loader2,
  RotateCcw,
} from 'lucide-react';

import { savePendingArtieDraft } from '~/lib/projects/pendingArtieDraft';

import { ActionCard } from './ActionCard';

import type { ArtieActionState } from './types';
import type { ArtieProjectDraft } from '~/lib/agents/artieActions';

type CreationState = Extract<ArtieActionState, { type: 'crear_proyecto' }>;

const primaryButtonClass = `
  inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl
  bg-primary px-4 text-sm font-semibold text-slate-950 transition-colors
  hover:bg-primary/90
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
  disabled:cursor-not-allowed disabled:opacity-50
`;

const secondaryButtonClass = `
  chat-icon-btn inline-flex h-9 items-center justify-center gap-1.5
  rounded-xl px-3 text-xs font-semibold
`;

interface CreateProjectCardProps {
  draft: ArtieProjectDraft;
  state?: CreationState;
  /** The request for this card is travelling right now. */
  isRunning: boolean;
  isSignedIn: boolean;
  disabled: boolean;
  onCreate: () => void;
}

/**
 * The project Artie drafted, and its creation. Created automatically only
 * after the person confirmed the problem card; otherwise it waits for the
 * "Crear proyecto" button.
 */
export function CreateProjectCard({
  draft,
  state,
  isRunning,
  isSignedIn,
  disabled,
  onCreate,
}: CreateProjectCardProps) {
  const status = state?.status;

  return (
    <ActionCard icon={FolderPlus} title={draft.titulo}>
      <ProjectSummary draft={draft} />

      <div role="status" aria-live="polite" className="mt-4">
        {status === 'done' && state?.href ? (
          <div className="space-y-3">
            <p className="flex items-center gap-2 text-sm font-semibold text-emerald-300">
              <CircleCheck aria-hidden="true" className="size-4" />
              ¡Tu proyecto está creado!
            </p>
            <Link
              href={state.href}
              className={`${primaryButtonClass} no-underline`}
            >
              Ver proyecto
              <ArrowRight aria-hidden="true" className="size-4" />
            </Link>
          </div>
        ) : !isSignedIn || status === 'needs_account' ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              Tu proyecto está listo. Crea tu cuenta gratis (estrenas 10 días de
              Premium) o inicia sesión y queda guardado en tu cuenta
              automáticamente.
            </p>
            <Link
              href="/sign-up"
              onClick={() => savePendingArtieDraft(draft, null)}
              className={`${primaryButtonClass} no-underline`}
            >
              Crear cuenta gratis
            </Link>
            <Link
              href="/sign-in"
              onClick={() => savePendingArtieDraft(draft, null)}
              className="
                block text-center text-xs font-medium text-muted-foreground
                underline-offset-4
                hover:underline
              "
            >
              Ya tengo cuenta
            </Link>
          </div>
        ) : status === 'creating' && isRunning ? (
          <p className="flex items-center gap-2 text-sm text-foreground">
            <Loader2
              aria-hidden="true"
              className="size-4 animate-spin text-primary motion-reduce:animate-none"
            />
            Creando tu proyecto…
          </p>
        ) : status === 'creating' ? (
          // Left mid-request (reload, closed tab): the outcome is unknown.
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              No pudimos confirmar si tu proyecto se creó. Revisa tus proyectos
              antes de intentarlo de nuevo.
            </p>
            <div className="flex flex-wrap gap-2">
              <Link href="/proyectos" className={secondaryButtonClass}>
                Ver mis proyectos
              </Link>
              <button
                type="button"
                disabled={disabled}
                onClick={onCreate}
                className={secondaryButtonClass}
              >
                <RotateCcw aria-hidden="true" className="size-3.5" />
                Reintentar
              </button>
            </div>
          </div>
        ) : status === 'blocked' ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {state?.message ??
                'Tu plan actual no te deja crear más proyectos.'}
            </p>
            <Link
              href="/planes"
              className={`${primaryButtonClass} no-underline`}
            >
              Ver planes
            </Link>
          </div>
        ) : status === 'error' ? (
          <div className="space-y-3">
            <p className="text-xs leading-relaxed text-rose-300">
              {state?.message ?? 'No se pudo guardar tu proyecto.'}
            </p>
            <button
              type="button"
              disabled={disabled}
              onClick={onCreate}
              className={secondaryButtonClass}
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reintentar
            </button>
          </div>
        ) : (
          <button
            type="button"
            disabled={disabled}
            onClick={onCreate}
            className={primaryButtonClass}
          >
            <FolderPlus aria-hidden="true" className="size-4" />
            Crear proyecto
          </button>
        )}
      </div>
    </ActionCard>
  );
}

const shortDate = new Intl.DateTimeFormat('es-CO', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
});

/** "2 dic – 15 dic" from two YYYY-MM-DD dates; '' when either is missing. */
function formatRange(startDate?: string, endDate?: string): string {
  if (!startDate || !endDate) return '';
  const format = (isoDate: string) => {
    const date = new Date(`${isoDate}T12:00:00Z`);
    return Number.isNaN(date.getTime())
      ? isoDate
      : shortDate.format(date).replace('.', '');
  };
  return `${format(startDate)} – ${format(endDate)}`;
}

/**
 * The plan exactly as it will be saved: the dates come from the server's
 * schedule (stamped by the chat route), so the project page shows the same.
 */
function ProjectSummary({ draft }: { draft: ArtieProjectDraft }) {
  const projectRange = formatRange(draft.fecha_inicio, draft.fecha_fin);

  return (
    <div className="space-y-3">
      {draft.problema ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {draft.problema}
        </p>
      ) : null}

      {draft.modo || draft.horas_semana || projectRange ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {draft.modo ? <span>Modo {draft.modo}</span> : null}
          {draft.horas_semana ? (
            <span>{draft.horas_semana} h por semana</span>
          ) : null}
          {projectRange ? <span>{projectRange}</span> : null}
        </p>
      ) : null}

      {draft.objetivos.length > 0 ? (
        <ol className="space-y-2.5">
          {draft.objetivos.map((objective, index) => {
            const objectiveRange = formatRange(
              objective.fecha_inicio,
              objective.fecha_fin
            );
            return (
              <li
                key={`${index}-${objective.titulo}`}
                className="rounded-xl border border-white/10 bg-white/[0.03] p-3"
              >
                <p className="flex flex-wrap items-center gap-1.5 text-xs font-semibold text-foreground">
                  <span className="text-primary">{index + 1}.</span>
                  {objective.titulo}
                  {objective.es_cobro ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-amber-300">
                      <Coins aria-hidden="true" className="size-2.5" />
                      Primer cobro
                    </span>
                  ) : null}
                </p>
                {objective.logro_esperado ? (
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Logro esperado: {objective.logro_esperado}
                  </p>
                ) : null}
                {objectiveRange ? (
                  <p className="mt-0.5 text-[10px] text-muted-foreground/80">
                    {objectiveRange}
                  </p>
                ) : null}
                {objective.actividades.length > 0 ? (
                  <ul className="mt-2 space-y-1">
                    {objective.actividades.map((activity, activityIndex) => {
                      const isCurrent = index === 0 && activityIndex === 0;
                      const activityRange = formatRange(
                        activity.fecha_inicio,
                        activity.fecha_fin
                      );
                      return (
                        <li
                          key={`${activityIndex}-${activity.titulo}`}
                          className="flex items-start gap-1.5 text-[11px] text-foreground/85"
                        >
                          <span className="shrink-0 font-semibold text-primary/80 tabular-nums">
                            {index + 1}.{activityIndex + 1}
                          </span>
                          <span className="min-w-0 flex-1">
                            {activity.titulo}
                            {isCurrent ? (
                              <span className="ml-1.5 rounded-md bg-sky-500/15 px-1.5 py-0.5 text-[9px] font-semibold text-sky-300">
                                En progreso
                              </span>
                            ) : null}
                          </span>
                          {activityRange ? (
                            <span className="shrink-0 text-[10px] text-muted-foreground tabular-nums">
                              {activityRange}
                            </span>
                          ) : null}
                        </li>
                      );
                    })}
                  </ul>
                ) : null}
              </li>
            );
          })}
        </ol>
      ) : null}
    </div>
  );
}
