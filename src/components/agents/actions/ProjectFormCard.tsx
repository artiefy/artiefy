'use client';

import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleCheck,
  ClipboardList,
  Send,
} from 'lucide-react';
import { type FormEvent, useId, useRef, useState } from 'react';
import type { ArtieChatMode } from '~/lib/agents/artieActions';
import { ActionCard } from './ActionCard';
import { ARTIE_CHAT_MODES, ARTIE_MODE_LABELS } from './artieChatModes';
import type { ArtieFormAnswers } from './types';

const PROJECT_TYPES = [
  'Un cliente o encargo que ya tengo',
  'Un negocio propio',
  'Una habilidad que quiero vender',
  'Otro',
] as const;

const STARTING_POINTS = [
  'Solo tengo la idea',
  'Ya hablé con posibles clientes',
  'Ya tengo una muestra',
  'Ya vendí alguna vez',
] as const;

const PAYERS = [
  { label: 'Personas', phrase: 'personas' },
  { label: 'Negocios', phrase: 'negocios' },
  { label: 'Ambos', phrase: 'personas y negocios' },
] as const;

const HOURS_OPTIONS = [
  { label: 'Menos de 3', phrase: 'menos de 3 horas' },
  { label: '3 a 5', phrase: '3 a 5 horas' },
  { label: '6 a 10', phrase: '6 a 10 horas' },
  { label: 'Más de 10', phrase: 'más de 10 horas' },
] as const;

type StepId =
  | 'projectType'
  | 'startingPoint'
  | 'payer'
  | 'hours'
  | 'date'
  | 'mode';

const QUESTIONS: Record<StepId, string> = {
  projectType: '¿Qué tipo de proyecto es?',
  startingPoint: '¿Desde dónde arrancas?',
  payer: '¿Quién te pagaría?',
  hours: '¿Cuántas horas por semana le puedes dedicar?',
  date: '¿Para cuándo quieres tu primer cobro?',
  mode: '¿Cómo quieres que te acompañe Artie?',
};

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

/** Today in Bogotá as YYYY-MM-DD, the calendar the person plans with. */
const todayInBogota = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Bogota' }).format(
    new Date()
  );

/**
 * The one message the form sends, one answer per line. The labels match
 * the fields Artie fills when it drafts the project (punto_partida,
 * tipo_cliente, horas_semana…), so it maps each answer without guessing.
 */
export function buildFormMessage(answers: ArtieFormAnswers): string {
  const lines = ['Mis respuestas del formulario:'];

  if (answers.projectType) {
    lines.push(`- Tipo de proyecto: ${answers.projectType}`);
  }
  if (answers.startingPoint) {
    lines.push(`- Punto de partida: ${answers.startingPoint}`);
  }

  const payer = PAYERS.find((option) => option.label === answers.payer);
  const detail = answers.payerDetail?.trim().replace(/\.$/, '');
  if (payer) lines.push(`- Tipo de cliente: ${payer.phrase}`);
  if (detail) lines.push(`- Cliente: ${detail}`);

  const hours = HOURS_OPTIONS.find((option) => option.label === answers.hours);
  if (hours) lines.push(`- Horas por semana: ${hours.phrase}`);

  lines.push(
    answers.date
      ? `- Fecha meta del primer cobro: ${formatGoalDate(answers.date)} (${answers.date})`
      : '- Fecha meta del primer cobro: Sin fecha'
  );

  if (answers.mode) lines.push(`- Modo: ${ARTIE_MODE_LABELS[answers.mode]}`);

  return lines.join('\n');
}

interface ProjectFormCardProps {
  /** Ask "¿Cómo quieres que te acompañe Artie?" as the last question. */
  askMode: boolean;
  /** Mode chosen before the chat opened (the idea box), preselected. */
  defaultMode?: ArtieChatMode | null;
  /** Set once the form was sent: the card shows the answers, locked. */
  answers?: ArtieFormAnswers;
  disabled: boolean;
  onSubmit: (answers: ArtieFormAnswers, message: string) => void;
}

const optionClass = `
  flex min-h-11 w-full items-center gap-3 rounded-xl border border-white/10
  bg-white/[0.03] px-3 py-2.5 text-left text-sm text-foreground
  transition-colors hover:bg-white/[0.06]
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
  aria-pressed:border-primary/60 aria-pressed:bg-primary/10
  disabled:cursor-not-allowed disabled:opacity-50
`;

const primaryButtonClass = `
  inline-flex h-10 flex-1 items-center justify-center gap-2 rounded-xl
  bg-primary px-4 text-sm font-semibold text-slate-950 transition-colors
  hover:bg-primary/90
  focus-visible:outline-2 focus-visible:outline-offset-2
  focus-visible:outline-primary
  disabled:cursor-not-allowed disabled:opacity-50
`;

const secondaryButtonClass = `
  chat-icon-btn inline-flex h-10 items-center justify-center gap-1.5
  rounded-xl px-3 text-xs font-semibold
  disabled:cursor-not-allowed disabled:opacity-50
`;

/**
 * Artie's questions before it drafts the project, asked one at a time inside
 * the chat. Single-choice questions move on as soon as an option is picked;
 * "Atrás" goes back without losing what was answered.
 */
export function ProjectFormCard({
  askMode,
  defaultMode = null,
  answers,
  disabled,
  onSubmit,
}: ProjectFormCardProps) {
  const id = useId();
  const questionRef = useRef<HTMLHeadingElement>(null);
  const [step, setStep] = useState(0);
  const [dateError, setDateError] = useState('');
  const [draft, setDraft] = useState<ArtieFormAnswers>({
    projectType: '',
    startingPoint: '',
    payer: '',
    payerDetail: '',
    mode: defaultMode,
    hours: '',
    date: '',
  });

  if (answers) return <AnsweredForm answers={answers} />;

  const steps: StepId[] = askMode
    ? ['projectType', 'startingPoint', 'payer', 'hours', 'date', 'mode']
    : ['projectType', 'startingPoint', 'payer', 'hours', 'date'];
  const current = steps[Math.min(step, steps.length - 1)] ?? 'projectType';
  const isLast = step >= steps.length - 1;
  const questionId = `${id}-question`;

  const goTo = (next: number) => {
    setStep(Math.max(0, Math.min(next, steps.length - 1)));
    // The new question replaces the old one: keyboard and screen reader
    // users land on it instead of on a button that no longer exists.
    requestAnimationFrame(() => questionRef.current?.focus());
  };

  const submit = (next: ArtieFormAnswers) => {
    const final: ArtieFormAnswers = {
      ...next,
      mode: askMode ? next.mode : null,
      payerDetail: next.payerDetail?.trim() ?? '',
    };
    onSubmit(final, buildFormMessage(final));
  };

  /** Saves a single-choice answer and moves to the next question. */
  const choose = (patch: Partial<ArtieFormAnswers>) => {
    if (disabled) return;
    const next = { ...draft, ...patch };
    setDraft(next);
    goTo(step + 1);
  };

  /** "Siguiente" / "Enviar respuestas" (also Enter in a text field). */
  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (disabled) return;

    if (current === 'payer' && !draft.payer) return;
    if (current === 'mode' && !draft.mode) return;
    if (current === 'date') {
      if (draft.date && draft.date < todayInBogota()) {
        setDateError('Elige una fecha a partir de hoy.');
        return;
      }
      setDateError('');
    }

    if (isLast) submit(draft);
    else goTo(step + 1);
  };

  const skipDate = () => {
    if (disabled) return;
    const next = { ...draft, date: '' };
    setDraft(next);
    setDateError('');
    if (isLast) submit(next);
    else goTo(step + 1);
  };

  const canContinue =
    current === 'payer'
      ? Boolean(draft.payer)
      : current === 'mode'
        ? Boolean(draft.mode)
        : true;
  const showsPrimary =
    current === 'payer' || current === 'date' || current === 'mode';

  return (
    <ActionCard
      icon={ClipboardList}
      title="Cuéntame sobre tu proyecto"
      titleId={`${id}-heading`}
    >
      <form
        aria-labelledby={`${id}-heading`}
        onSubmit={handleSubmit}
        className="space-y-4"
      >
        <div className="space-y-1.5">
          <p
            id={`${id}-progress-label`}
            className="text-[11px] font-medium text-muted-foreground"
          >
            Pregunta {step + 1} de {steps.length}
          </p>
          <progress
            aria-labelledby={`${id}-progress-label`}
            max={steps.length}
            value={step + 1}
            className="block h-1 w-full appearance-none overflow-clip rounded-full border-0 bg-white/10 [&::-moz-progress-bar]:rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-transparent [&::-webkit-progress-value]:rounded-full [&::-webkit-progress-value]:bg-primary [&::-webkit-progress-value]:transition-[inline-size] [&::-webkit-progress-value]:duration-300"
          />
        </div>

        <div role="group" aria-labelledby={questionId} className="space-y-3">
          <h5
            key={current}
            id={questionId}
            ref={questionRef}
            tabIndex={-1}
            className="text-sm font-semibold text-foreground focus:outline-none"
          >
            {QUESTIONS[current]}
          </h5>

          {current === 'projectType' ? (
            <ChoiceList
              options={PROJECT_TYPES}
              value={draft.projectType}
              disabled={disabled}
              onChoose={(projectType) => choose({ projectType })}
            />
          ) : null}

          {current === 'startingPoint' ? (
            <ChoiceList
              options={STARTING_POINTS}
              value={draft.startingPoint}
              disabled={disabled}
              onChoose={(startingPoint) => choose({ startingPoint })}
            />
          ) : null}

          {current === 'payer' ? (
            <>
              <div className="grid grid-cols-3 gap-2">
                {PAYERS.map((option) => (
                  <button
                    key={option.label}
                    type="button"
                    aria-pressed={draft.payer === option.label}
                    disabled={disabled}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, payer: option.label }))
                    }
                    className={`${optionClass} justify-center text-center`}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
              <div className="space-y-1.5">
                <label
                  htmlFor={`${id}-payer-detail`}
                  className="block text-xs font-medium text-foreground/90"
                >
                  ¿Quiénes, más o menos?{' '}
                  <span className="font-normal text-muted-foreground">
                    (opcional)
                  </span>
                </label>
                <input
                  id={`${id}-payer-detail`}
                  type="text"
                  maxLength={200}
                  autoComplete="off"
                  enterKeyHint="next"
                  value={draft.payerDetail ?? ''}
                  onChange={(event) =>
                    setDraft((prev) => ({
                      ...prev,
                      payerDetail: event.target.value,
                    }))
                  }
                  aria-describedby={`${id}-payer-hint`}
                  className="artie-chat-input w-full rounded-xl px-3 py-2 text-base text-foreground placeholder:text-muted-foreground lg:text-sm"
                />
                <p
                  id={`${id}-payer-hint`}
                  className="text-[11px] text-muted-foreground"
                >
                  Por ejemplo: dueños de cafeterías de tu barrio.
                </p>
              </div>
            </>
          ) : null}

          {current === 'hours' ? (
            <div className="grid grid-cols-2 gap-2">
              {HOURS_OPTIONS.map((option) => (
                <button
                  key={option.label}
                  type="button"
                  aria-pressed={draft.hours === option.label}
                  disabled={disabled}
                  onClick={() => choose({ hours: option.label })}
                  className={`${optionClass} justify-center text-center`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          ) : null}

          {current === 'date' ? (
            <div className="space-y-1.5">
              <label htmlFor={`${id}-date`} className="sr-only">
                Fecha de tu primer cobro
              </label>
              <input
                id={`${id}-date`}
                type="date"
                value={draft.date}
                onChange={(event) => {
                  setDateError('');
                  setDraft((prev) => ({ ...prev, date: event.target.value }));
                }}
                aria-invalid={dateError ? true : undefined}
                aria-describedby={`${id}-date-hint`}
                className="artie-chat-input w-full rounded-xl px-3 py-2 text-base text-foreground [color-scheme:dark] lg:text-sm"
              />
              <p
                id={`${id}-date-hint`}
                aria-live="polite"
                className={
                  dateError
                    ? 'text-[11px] text-rose-300'
                    : 'text-[11px] text-muted-foreground'
                }
              >
                {dateError ||
                  'Si no la tienes clara, Artie arma el plan para 60 días.'}
              </p>
            </div>
          ) : null}

          {current === 'mode' ? (
            <div className="grid gap-2">
              {ARTIE_CHAT_MODES.map((option) => {
                const Icon = option.icon;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={draft.mode === option.id}
                    disabled={disabled}
                    onClick={() =>
                      setDraft((prev) => ({ ...prev, mode: option.id }))
                    }
                    className={optionClass}
                  >
                    <Icon
                      aria-hidden="true"
                      className="size-4 shrink-0 text-primary"
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">
                        {option.label}
                      </span>
                      <span className="block text-xs text-muted-foreground">
                        {option.description}
                      </span>
                    </span>
                    {draft.mode === option.id ? (
                      <Check
                        aria-hidden="true"
                        className="size-4 shrink-0 text-primary"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {step > 0 ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => goTo(step - 1)}
              className={secondaryButtonClass}
            >
              <ArrowLeft aria-hidden="true" className="size-3.5" />
              Atrás
            </button>
          ) : null}
          {current === 'date' ? (
            <button
              type="button"
              disabled={disabled}
              onClick={skipDate}
              className={secondaryButtonClass}
            >
              Sin fecha
            </button>
          ) : null}
          {showsPrimary ? (
            <button
              type="submit"
              disabled={disabled || !canContinue}
              className={primaryButtonClass}
            >
              {isLast ? (
                <>
                  <Send aria-hidden="true" className="size-4" />
                  Enviar respuestas
                </>
              ) : (
                <>
                  Siguiente
                  <ArrowRight aria-hidden="true" className="size-4" />
                </>
              )}
            </button>
          ) : null}
        </div>
      </form>
    </ActionCard>
  );
}

function ChoiceList({
  options,
  value,
  disabled,
  onChoose,
}: {
  options: readonly string[];
  value: string | undefined;
  disabled: boolean;
  onChoose: (label: string) => void;
}) {
  return (
    <div className="grid gap-2">
      {options.map((label) => (
        <button
          key={label}
          type="button"
          aria-pressed={value === label}
          disabled={disabled}
          onClick={() => onChoose(label)}
          className={optionClass}
        >
          <span className="min-w-0 flex-1">{label}</span>
          {value === label ? (
            <Check
              aria-hidden="true"
              className="size-4 shrink-0 text-primary"
            />
          ) : null}
        </button>
      ))}
    </div>
  );
}

/** The form once sent: what the person answered, locked. */
function AnsweredForm({ answers }: { answers: ArtieFormAnswers }) {
  const payer = [answers.payer, answers.payerDetail?.trim()]
    .filter(Boolean)
    .join(': ');
  // Older chats saved the one-page form (client and "¿Qué ya hiciste?").
  const legacyClient = answers.client?.trim();
  const legacyDone = answers.done ?? [];

  return (
    <ActionCard icon={CircleCheck} title="Respuestas enviadas">
      <dl className="space-y-1.5 text-xs text-muted-foreground">
        {answers.projectType ? (
          <AnswerRow label="Tipo de proyecto" value={answers.projectType} />
        ) : null}
        {answers.startingPoint ? (
          <AnswerRow label="Arrancas desde" value={answers.startingPoint} />
        ) : null}
        {payer ? <AnswerRow label="Te pagarían" value={payer} /> : null}
        {legacyClient ? (
          <AnswerRow label="Cliente" value={legacyClient} />
        ) : null}
        {legacyDone.length > 0 ? (
          <AnswerRow label="Ya hiciste" value={legacyDone.join(', ')} />
        ) : null}
        {answers.hours ? (
          <AnswerRow label="Horas por semana" value={answers.hours} />
        ) : null}
        <AnswerRow
          label="Primer cobro"
          value={answers.date ? formatGoalDate(answers.date) : 'Sin fecha'}
        />
        {answers.mode ? (
          <AnswerRow label="Modo" value={ARTIE_MODE_LABELS[answers.mode]} />
        ) : null}
      </dl>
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
