'use client';

import { type FormEvent, useId, useState } from 'react';

import { Crosshair, Pencil, Rocket, Target } from 'lucide-react';

import { ActionCard } from './ActionCard';

import type { ArtieProblemChoice } from './types';
import type { ArtieAction } from '~/lib/agents/artieActions';

type ProblemAction = Extract<ArtieAction, { type: 'proponer_problema' }>;

const CHOICE_LABELS: Record<ArtieProblemChoice, string> = {
  create: 'Pediste crear el proyecto',
  focus: 'Pediste enfocarlo más',
  edit: 'Enviaste tu versión del problema',
};

/**
 * The confirmation carries the problem itself: the agent's memory keeps the
 * text of each turn but not its cards, so without it Artie proposes the
 * problem again instead of creating the project.
 */
function buildCreateMessage(action: ProblemAction): string {
  const client = action.cliente ? ` Cliente: ${action.cliente}.` : '';
  return `Sí, crea el proyecto con este problema: ${action.problema}${client}`;
}

const FOCUS_MESSAGE =
  'Enfócalo más: propón un cliente más específico o una primera versión más pequeña';

const secondaryButtonClass = `
  chat-icon-btn inline-flex h-9 items-center justify-center gap-1.5
  rounded-xl px-3 text-xs font-semibold
`;

interface ProblemCardProps {
  action: ProblemAction;
  /** Set once the person answered: the card stays, its buttons go. */
  choice?: ArtieProblemChoice;
  disabled: boolean;
  onChoose: (choice: ArtieProblemChoice, message: string) => void;
}

/**
 * The problem Artie proposes before creating anything. The person confirms
 * it, asks for a sharper version, or rewrites it; typing in the chat works
 * just as well.
 */
export function ProblemCard({
  action,
  choice,
  disabled,
  onChoose,
}: ProblemCardProps) {
  const id = useId();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(action.problema);

  const handleEditSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = draft.trim();
    if (!text || disabled) return;
    setIsEditing(false);
    onChoose('edit', `Usa esta versión del problema: ${text}`);
  };

  return (
    <ActionCard icon={Target} title="Tu problema">
      <p className="text-sm leading-relaxed text-foreground">
        {action.problema}
      </p>

      <dl className="mt-3 space-y-2 text-xs">
        {action.cliente ? (
          <div>
            <dt className="font-semibold text-foreground/80">Cliente</dt>
            <dd className="text-muted-foreground">{action.cliente}</dd>
          </div>
        ) : null}
        {action.alternativa_actual ? (
          <div>
            <dt className="font-semibold text-foreground/80">
              Hoy lo resuelve así
            </dt>
            <dd className="text-muted-foreground">
              {action.alternativa_actual}
            </dd>
          </div>
        ) : null}
        {action.supuestos.length > 0 ? (
          <div>
            <dt className="font-semibold text-foreground/80">
              Supuestos por comprobar
            </dt>
            <dd>
              <ul className="mt-1 list-disc space-y-0.5 pl-4 text-muted-foreground">
                {action.supuestos.map((assumption) => (
                  <li key={assumption}>{assumption}</li>
                ))}
              </ul>
            </dd>
          </div>
        ) : null}
      </dl>

      {choice ? (
        <p className="mt-3 text-[11px] font-medium text-primary">
          {CHOICE_LABELS[choice]}
        </p>
      ) : isEditing ? (
        <form onSubmit={handleEditSubmit} className="mt-4 space-y-2">
          <label
            htmlFor={`${id}-problem`}
            className="block text-xs font-semibold text-foreground"
          >
            Escribe el problema con tus palabras
          </label>
          <textarea
            id={`${id}-problem`}
            name="problem"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            rows={3}
            maxLength={600}
            required
            className="
              artie-chat-input w-full rounded-xl px-3 py-2 text-base
              text-foreground
              lg:text-sm
            "
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={disabled}
              className="
                inline-flex h-9 items-center justify-center rounded-xl
                bg-primary px-3 text-xs font-semibold text-slate-950
                transition-colors
                hover:bg-primary/90
                focus-visible:outline-2 focus-visible:outline-offset-2
                focus-visible:outline-primary
                disabled:cursor-not-allowed disabled:opacity-50
              "
            >
              Usar esta versión
            </button>
            <button
              type="button"
              onClick={() => {
                setIsEditing(false);
                setDraft(action.problema);
              }}
              className={secondaryButtonClass}
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChoose('create', buildCreateMessage(action))}
            className="
              inline-flex h-9 items-center justify-center gap-1.5 rounded-xl
              bg-primary px-3 text-xs font-semibold text-slate-950
              transition-colors
              hover:bg-primary/90
              focus-visible:outline-2 focus-visible:outline-offset-2
              focus-visible:outline-primary
              disabled:cursor-not-allowed disabled:opacity-50
            "
          >
            <Rocket aria-hidden="true" className="size-3.5" />
            Crear proyecto
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => onChoose('focus', FOCUS_MESSAGE)}
            className={secondaryButtonClass}
          >
            <Crosshair aria-hidden="true" className="size-3.5" />
            Enfocar más
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={() => setIsEditing(true)}
            className={secondaryButtonClass}
          >
            <Pencil aria-hidden="true" className="size-3.5" />
            Editar
          </button>
        </div>
      )}
    </ActionCard>
  );
}
