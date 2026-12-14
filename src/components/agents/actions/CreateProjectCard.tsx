'use client';

import {
  ArrowRight,
  Check,
  CircleCheck,
  Coins,
  FolderPlus,
  Loader2,
  PencilLine,
  RotateCcw,
} from 'lucide-react';
import Link from 'next/link';
import { useId, useState } from 'react';
import type {
  ArtieChatMode,
  ArtieProjectDraft,
} from '~/lib/agents/artieActions';
import { savePendingArtieDraft } from '~/lib/projects/pendingArtieDraft';
import { formatPlanRange } from '~/lib/projects/planDates';
import { ActionCard } from './ActionCard';
import { ARTIE_CHAT_MODES, fromDraftMode, toDraftMode } from './artieChatModes';
import type { ArtieActionState } from './types';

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

const improveButtonClass = `
  chat-icon-btn inline-flex h-10 w-full items-center justify-center gap-2
  rounded-xl px-4 text-sm font-semibold
  disabled:cursor-not-allowed disabled:opacity-50
`;

const modeOptionClass = `
  flex min-h-11 items-start gap-2 rounded-xl border border-white/10
  bg-white/[0.03] p-2.5 text-left transition-colors hover:bg-white/[0.06]
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
  aria-pressed:border-primary/60 aria-pressed:bg-primary/10
  disabled:cursor-not-allowed disabled:opacity-50
`;

interface CreateProjectCardProps {
  draft: ArtieProjectDraft;
  state?: CreationState;
  /** Mode of the conversation, used when the draft does not carry one. */
  defaultMode: ArtieChatMode | null;
  /** The request for this card is travelling right now. */
  isRunning: boolean;
  isSignedIn: boolean;
  /** A chat reply is in flight: "Seguir mejorándolo" has to wait for it. */
  disabled: boolean;
  /** Creating does not go through the chat: only its own request blocks it. */
  createDisabled: boolean;
  onCreate: (mode: ArtieChatMode) => void;
  /** "Seguir mejorándolo": back to Artie to adjust the plan. */
  onImprove: () => void;
}

/**
 * The project Artie drafted, and the last step before saving it: the person
 * picks how Artie accompanies them and either creates it or keeps improving
 * it with Artie. Nothing is saved until they press "Sí, crear el proyecto".
 */
export function CreateProjectCard({
  draft,
  state,
  defaultMode,
  isRunning,
  isSignedIn,
  disabled,
  createDisabled,
  onCreate,
  onImprove,
}: CreateProjectCardProps) {
  const id = useId();
  const status = state?.status;
  const [mode, setMode] = useState<ArtieChatMode>(() =>
    fromDraftMode(draft.modo, defaultMode)
  );
  const draftWithMode: ArtieProjectDraft = {
    ...draft,
    modo: toDraftMode(mode),
  };
  const isDeciding = status === undefined || status === 'improving';

  return (
    <ActionCard icon={FolderPlus} title={draft.titulo}>
      <ProjectSummary draft={draft} />

      {isDeciding ? (
        <div
          role="group"
          aria-labelledby={`${id}-mode`}
          className="mt-4 space-y-2"
        >
          <p
            id={`${id}-mode`}
            className="text-xs font-semibold text-foreground"
          >
            ¿Cómo quieres que te acompañe Artie?
          </p>
          <div className="grid grid-cols-2 gap-2">
            {ARTIE_CHAT_MODES.map((option) => {
              const Icon = option.icon;
              return (
                <button
                  key={option.id}
                  type="button"
                  aria-pressed={mode === option.id}
                  disabled={createDisabled}
                  onClick={() => setMode(option.id)}
                  className={modeOptionClass}
                >
                  <Icon
                    aria-hidden="true"
                    className="mt-0.5 size-3.5 shrink-0 text-primary"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center gap-1 text-xs font-semibold text-foreground">
                      {option.label}
                      {mode === option.id ? (
                        <Check
                          aria-hidden="true"
                          className="size-3 text-primary"
                        />
                      ) : null}
                    </span>
                    <span className="block text-[11px] text-muted-foreground">
                      {option.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}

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
              Ir a mi proyecto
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
              onClick={() => savePendingArtieDraft(draftWithMode, mode)}
              className={`${primaryButtonClass} no-underline`}
            >
              Crear cuenta gratis
            </Link>
            <Link
              href="/sign-in"
              onClick={() => savePendingArtieDraft(draftWithMode, mode)}
              className="block text-center text-xs font-medium text-muted-foreground underline-offset-4 hover:underline"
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
                disabled={createDisabled}
                onClick={() => onCreate(mode)}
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
              disabled={createDisabled}
              onClick={() => onCreate(mode)}
              className={secondaryButtonClass}
            >
              <RotateCcw aria-hidden="true" className="size-3.5" />
              Reintentar
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <p className="text-xs leading-relaxed text-muted-foreground">
              {status === 'improving'
                ? 'Le pediste a Artie seguir mejorándolo. Crea el plan ajustado cuando te lo muestre, o crea esta versión.'
                : '¿Creamos tu proyecto con este plan o prefieres seguir mejorándolo con Artie?'}
            </p>
            <button
              type="button"
              disabled={createDisabled}
              onClick={() => onCreate(mode)}
              className={primaryButtonClass}
            >
              <FolderPlus aria-hidden="true" className="size-4" />
              {status === 'improving'
                ? 'Crear esta versión'
                : 'Sí, crear el proyecto'}
            </button>
            {status === 'improving' ? null : (
              <button
                type="button"
                disabled={disabled}
                onClick={onImprove}
                className={improveButtonClass}
              >
                <PencilLine aria-hidden="true" className="size-4" />
                Seguir mejorándolo
              </button>
            )}
          </div>
        )}
      </div>
    </ActionCard>
  );
}

/**
 * The plan exactly as it will be saved: the dates come from the server's
 * schedule (stamped by the chat route), so the project page shows the same.
 */
function ProjectSummary({ draft }: { draft: ArtieProjectDraft }) {
  const projectRange = formatPlanRange(draft.fecha_inicio, draft.fecha_fin);

  return (
    <div className="space-y-3">
      {draft.problema ? (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {draft.problema}
        </p>
      ) : null}

      {draft.horas_semana || projectRange ? (
        <p className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
          {draft.horas_semana ? (
            <span>{draft.horas_semana} h por semana</span>
          ) : null}
          {projectRange ? <span>{projectRange}</span> : null}
        </p>
      ) : null}

      {draft.objetivos.length > 0 ? (
        <ol className="space-y-2.5">
          {draft.objetivos.map((objective, index) => {
            const objectiveRange = formatPlanRange(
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
                      const activityRange = formatPlanRange(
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
