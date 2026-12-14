'use client';

import type { ArtieAction, ArtieChatMode } from '~/lib/agents/artieActions';
import { CreateProjectCard } from './CreateProjectCard';
import { EvaluationCard } from './EvaluationCard';
import { ProblemCard } from './ProblemCard';
import { ProjectFormCard } from './ProjectFormCard';
import type {
  ArtieActionState,
  ArtieFormAnswers,
  ArtieProblemChoice,
} from './types';

interface ArtieActionCardsProps {
  actions: ArtieAction[];
  /** Keyed by the action's index in `actions`. */
  states?: Record<string, ArtieActionState>;
  /**
   * Mode already known for this conversation. The form still asks the mode
   * first (the product asks it in the chat), with this one preselected.
   */
  knownMode: ArtieChatMode | null;
  isSignedIn: boolean;
  /** A reply is in flight or the composer is blocked. */
  disabled: boolean;
  /** Whether the project of the card at `index` is being created now. */
  isCreating: (index: number) => boolean;
  onFormSubmit: (
    index: number,
    answers: ArtieFormAnswers,
    message: string
  ) => void;
  onProblemChoice: (
    index: number,
    choice: ArtieProblemChoice,
    message: string
  ) => void;
  onCreateProject: (index: number, mode: ArtieChatMode) => void;
  /** "Seguir mejorándolo" on the card at `index`. */
  onImproveProject: (index: number) => void;
}

/** The cards Artie attached to one reply, in the order it sent them. */
export function ArtieActionCards({
  actions,
  states,
  knownMode,
  isSignedIn,
  disabled,
  isCreating,
  onFormSubmit,
  onProblemChoice,
  onCreateProject,
  onImproveProject,
}: ArtieActionCardsProps) {
  return actions.map((action, index) => {
    const state = states?.[String(index)];

    switch (action.type) {
      case 'abrir_formulario_proyecto':
        return (
          <ProjectFormCard
            key={index}
            askMode
            defaultMode={knownMode}
            answers={
              state?.type === 'abrir_formulario_proyecto'
                ? state.answers
                : undefined
            }
            disabled={disabled}
            onSubmit={(answers, message) =>
              onFormSubmit(index, answers, message)
            }
          />
        );
      case 'proponer_problema':
        return (
          <ProblemCard
            key={index}
            action={action}
            choice={
              state?.type === 'proponer_problema' ? state.choice : undefined
            }
            disabled={disabled}
            onChoose={(choice, message) =>
              onProblemChoice(index, choice, message)
            }
          />
        );
      case 'mostrar_evaluacion':
        return <EvaluationCard key={index} action={action} />;
      case 'crear_proyecto':
        return (
          <CreateProjectCard
            key={index}
            draft={action.proyecto}
            state={state?.type === 'crear_proyecto' ? state : undefined}
            defaultMode={knownMode}
            isRunning={isCreating(index)}
            isSignedIn={isSignedIn}
            disabled={disabled}
            // Creating does not go through the chat, so only its own
            // request in flight holds the button.
            createDisabled={isCreating(index)}
            onCreate={(mode) => onCreateProject(index, mode)}
            onImprove={() => onImproveProject(index)}
          />
        );
      default:
        return null;
    }
  });
}
