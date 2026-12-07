import type { ArtieChatMode } from '~/lib/agents/artieActions';

/** What the person answered in the project form card. */
export interface ArtieFormAnswers {
  /** Null when the mode was already known and the question was skipped. */
  mode: ArtieChatMode | null;
  client: string;
  /** Labels of the "¿Qué ya hiciste?" boxes that were ticked. */
  done: string[];
  /** Label of the weekly-hours option, '' when none was picked. */
  hours: string;
  /** YYYY-MM-DD, '' when no date was set. */
  date: string;
}

export type ArtieProblemChoice = 'create' | 'focus' | 'edit';

export type ArtieCreationStatus =
  | 'creating'
  | 'done'
  | 'needs_account'
  | 'blocked'
  | 'error';

/**
 * Outcome of one action card, stored on its message (keyed by the action's
 * index) so the chat history remembers it: an answered form stays answered
 * and a created project is never created again after a reload.
 */
export type ArtieActionState =
  | { type: 'abrir_formulario_proyecto'; answers: ArtieFormAnswers }
  | { type: 'proponer_problema'; choice: ArtieProblemChoice }
  | {
      type: 'crear_proyecto';
      status: ArtieCreationStatus;
      projectId?: number;
      href?: string;
      message?: string;
    };
