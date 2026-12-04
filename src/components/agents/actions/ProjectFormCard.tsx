'use client';

import { type FormEvent, useId } from 'react';

import { CircleCheck, ClipboardList, Send } from 'lucide-react';

import { MODE_OPTIONS } from '~/components/projects/Modals/ProjectModeChooser';

import { ActionCard } from './ActionCard';

import type { ArtieFormAnswers } from './types';
import type { ArtieChatMode } from '~/lib/agents/artieActions';

const DONE_OPTIONS = [
  {
    label: 'Ya hablé con posibles clientes',
    phrase: 'hablé con posibles clientes',
  },
  {
    label: 'Ya tengo una muestra o prototipo',
    phrase: 'tengo una muestra o prototipo',
  },
  {
    label: 'Ya tengo un cliente o encargo',
    phrase: 'tengo un cliente o encargo',
  },
] as const;

const HOURS_OPTIONS = [
  { label: 'Menos de 3', phrase: 'menos de 3 horas' },
  { label: '3 a 5', phrase: '3 a 5 horas' },
  { label: '6 a 10', phrase: '6 a 10 horas' },
  { label: 'Más de 10', phrase: 'más de 10 horas' },
] as const;

const MODE_LABELS: Record<ArtieChatMode, string> = {
  guided: 'Guiado',
  copilot: 'Copiloto',
};

const isChatMode = (value: unknown): value is ArtieChatMode =>
  value === 'guided' || value === 'copilot';

/** "15 de enero de 2027" from "2027-01-15", without a timezone shift. */
export function formatGoalDate(isoDate: string): string {
  const date = new Date(`${isoDate}T12:00:00Z`);
  if (Number.isNaN(date.getTime())) return isoDate;
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/** "a, b y c" — the way the answers read in a sentence. */
function joinPhrases(phrases: string[]): string {
  if (phrases.length <= 1) return phrases[0] ?? '';
  return `${phrases.slice(0, -1).join(', ')} y ${phrases.at(-1)}`;
}

/**
 * The one message the form sends: every answer in plain Spanish, so Artie
 * reads it like anything else the person could have typed.
 */
export function buildFormMessage(answers: ArtieFormAnswers): string {
  const lines: string[] = [];

  if (answers.mode) lines.push(`Modo: ${MODE_LABELS[answers.mode]}.`);

  lines.push(
    answers.client
      ? `Mi cliente: ${answers.client.replace(/\.$/, '')}.`
      : 'Todavía no sé quién sería mi cliente.'
  );

  const done = DONE_OPTIONS.filter((option) =>
    answers.done.includes(option.label)
  ).map((option) => option.phrase);
  lines.push(
    done.length > 0
      ? `Ya hice: ${joinPhrases(done)}.`
      : 'Todavía no he hecho nada de eso.'
  );

  const hours = HOURS_OPTIONS.find((option) => option.label === answers.hours);
  if (hours) lines.push(`Puedo dedicarle ${hours.phrase} por semana.`);

  lines.push(
    answers.date
      ? `Quiero mi primer cobro para el ${formatGoalDate(answers.date)}.`
      : 'Todavía no tengo fecha para mi primer cobro.'
  );

  return lines.join(' ');
}

interface ProjectFormCardProps {
  /** Ask "¿Cómo quieres crearlo con Artie?" first. */
  askMode: boolean;
  /** Mode chosen before the chat opened (the idea box), preselected. */
  defaultMode?: ArtieChatMode | null;
  /** Set once the form was sent: the card shows the answers, locked. */
  answers?: ArtieFormAnswers;
  disabled: boolean;
  onSubmit: (answers: ArtieFormAnswers, message: string) => void;
}

const fieldsetClass = 'space-y-2';
const legendClass = 'mb-2 text-sm font-semibold text-foreground';

/**
 * Artie's questions before it drafts the project, as one inline form. Every
 * answer is optional except the mode (when asked), so nobody gets stuck on a
 * question they cannot answer yet; Artie follows up in the conversation.
 */
export function ProjectFormCard({
  askMode,
  defaultMode = null,
  answers,
  disabled,
  onSubmit,
}: ProjectFormCardProps) {
  const id = useId();
  const headingId = `${id}-heading`;

  if (answers) {
    return (
      <ActionCard icon={CircleCheck} title="Respuestas enviadas">
        <dl className="space-y-1.5 text-xs text-muted-foreground">
          {answers.mode ? (
            <AnswerRow label="Modo" value={MODE_LABELS[answers.mode]} />
          ) : null}
          <AnswerRow label="Cliente" value={answers.client || 'Sin definir'} />
          <AnswerRow
            label="Ya hiciste"
            value={
              answers.done.length > 0 ? answers.done.join(', ') : 'Nada aún'
            }
          />
          {answers.hours ? (
            <AnswerRow label="Horas por semana" value={answers.hours} />
          ) : null}
          <AnswerRow
            label="Primer cobro"
            value={answers.date ? formatGoalDate(answers.date) : 'Sin fecha'}
          />
        </dl>
      </ActionCard>
    );
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    const data = new FormData(event.currentTarget);
    const mode = data.get('mode');
    const next: ArtieFormAnswers = {
      mode: askMode && isChatMode(mode) ? mode : null,
      client: String(data.get('client') ?? '').trim(),
      done: data
        .getAll('done')
        .map(String)
        .filter((label) =>
          DONE_OPTIONS.some((option) => option.label === label)
        ),
      hours: String(data.get('hours') ?? ''),
      date: String(data.get('date') ?? ''),
    };

    onSubmit(next, buildFormMessage(next));
  };

  return (
    <ActionCard
      icon={ClipboardList}
      title="Antes de crear tu proyecto"
      titleId={headingId}
    >
      <form
        aria-labelledby={headingId}
        onSubmit={handleSubmit}
        className="space-y-5"
      >
        {askMode ? (
          <fieldset className={fieldsetClass}>
            <legend className={legendClass}>
              ¿Cómo quieres crearlo con Artie?{' '}
              <span aria-hidden="true" className="text-primary">
                *
              </span>
            </legend>
            <div className="grid gap-2">
              {MODE_OPTIONS.map((option) => {
                const Icon = option.icon;
                const optionId = `${id}-mode-${option.id}`;
                return (
                  <div key={option.id} className="relative">
                    <input
                      type="radio"
                      id={optionId}
                      name="mode"
                      value={option.id}
                      required
                      defaultChecked={option.id === defaultMode}
                      disabled={option.disabled}
                      className="peer sr-only"
                    />
                    <label
                      htmlFor={optionId}
                      className="
                        flex cursor-pointer gap-3 rounded-xl border
                        border-white/10 bg-white/[0.03] p-3 transition-colors
                        peer-checked:border-primary/60 peer-checked:bg-primary/10
                        peer-focus-visible:outline-2
                        peer-focus-visible:outline-offset-2
                        peer-focus-visible:outline-primary
                        peer-disabled:cursor-not-allowed
                        peer-disabled:opacity-50
                        hover:bg-white/[0.06]
                      "
                    >
                      <Icon
                        aria-hidden="true"
                        className="mt-0.5 size-4 shrink-0 text-primary"
                      />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
                          {option.label}
                          {option.badge ? (
                            <span className="rounded-md bg-accent px-1.5 py-0.5 text-[9px] font-semibold text-accent-foreground">
                              {option.badge}
                            </span>
                          ) : null}
                        </span>
                        <span className="block text-xs text-muted-foreground">
                          {option.description}
                        </span>
                        <span className="mt-1 block text-[11px] font-medium">
                          <span className="text-primary">
                            Tú {option.userShare}%
                          </span>
                          <span className="text-muted-foreground"> · </span>
                          <span className="text-accent">
                            Artie {100 - option.userShare}%
                          </span>
                        </span>
                      </span>
                    </label>
                  </div>
                );
              })}
            </div>
          </fieldset>
        ) : null}

        <div className="space-y-1.5">
          <label
            htmlFor={`${id}-client`}
            className="block text-sm font-semibold text-foreground"
          >
            ¿Quién sería tu cliente?
          </label>
          <input
            id={`${id}-client`}
            name="client"
            type="text"
            maxLength={200}
            autoComplete="off"
            enterKeyHint="next"
            aria-describedby={`${id}-client-hint`}
            className="
              artie-chat-input w-full rounded-xl px-3 py-2 text-base
              text-foreground
              placeholder:text-muted-foreground
              lg:text-sm
            "
          />
          <p
            id={`${id}-client-hint`}
            className="text-[11px] text-muted-foreground"
          >
            Por ejemplo: dueños de cafeterías de tu barrio.
          </p>
        </div>

        <fieldset className={fieldsetClass}>
          <legend className={legendClass}>¿Qué ya hiciste?</legend>
          {DONE_OPTIONS.map((option, index) => {
            const optionId = `${id}-done-${index}`;
            return (
              <div key={option.label} className="flex items-center gap-2.5">
                <input
                  type="checkbox"
                  id={optionId}
                  name="done"
                  value={option.label}
                  className="size-4 shrink-0 accent-primary"
                />
                <label
                  htmlFor={optionId}
                  className="py-1 text-sm text-foreground/90"
                >
                  {option.label}
                </label>
              </div>
            );
          })}
        </fieldset>

        <fieldset className={fieldsetClass}>
          <legend className={legendClass}>
            ¿Cuántas horas por semana le puedes dedicar?
          </legend>
          <div className="grid grid-cols-2 gap-2">
            {HOURS_OPTIONS.map((option, index) => {
              const optionId = `${id}-hours-${index}`;
              return (
                <div key={option.label} className="relative">
                  <input
                    type="radio"
                    id={optionId}
                    name="hours"
                    value={option.label}
                    className="peer sr-only"
                  />
                  <label
                    htmlFor={optionId}
                    className="
                      flex min-h-10 cursor-pointer items-center justify-center
                      rounded-xl border border-white/10 bg-white/[0.03] px-2
                      text-sm text-foreground transition-colors
                      peer-checked:border-primary/60 peer-checked:bg-primary/10
                      peer-checked:text-primary
                      peer-focus-visible:outline-2
                      peer-focus-visible:outline-offset-2
                      peer-focus-visible:outline-primary
                      hover:bg-white/[0.06]
                    "
                  >
                    {option.label}
                  </label>
                </div>
              );
            })}
          </div>
        </fieldset>

        <div className="space-y-1.5">
          <label
            htmlFor={`${id}-date`}
            className="block text-sm font-semibold text-foreground"
          >
            ¿Para cuándo quieres tu primer cobro?{' '}
            <span className="font-normal text-muted-foreground">
              (opcional)
            </span>
          </label>
          <input
            id={`${id}-date`}
            name="date"
            type="date"
            className="
              artie-chat-input w-full rounded-xl px-3 py-2 text-base
              text-foreground [color-scheme:dark]
              lg:text-sm
            "
          />
        </div>

        <button
          type="submit"
          disabled={disabled}
          className="
            inline-flex h-10 w-full items-center justify-center gap-2
            rounded-xl bg-primary px-4 text-sm font-semibold text-slate-950
            transition-colors
            hover:bg-primary/90
            focus-visible:outline-2 focus-visible:outline-offset-2
            focus-visible:outline-primary
            disabled:cursor-not-allowed disabled:opacity-50
          "
        >
          <Send aria-hidden="true" className="size-4" />
          Enviar respuestas
        </button>
      </form>
    </ActionCard>
  );
}

function AnswerRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex gap-2">
      <dt className="shrink-0 font-medium text-foreground/80">{label}:</dt>
      <dd className="min-w-0 break-words">{value}</dd>
    </div>
  );
}
