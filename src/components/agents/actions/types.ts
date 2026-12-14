import type { ArtieChatMode } from '~/lib/agents/artieActions';

/**
 * What the person answered in the project form card, one question at a time.
 * Every value is the label of the option they picked ('' when skipped).
 */
export interface ArtieFormAnswers {
  /** "Un negocio propio", "Una habilidad que quiero vender"… */
  projectType?: string;
  /** "Solo tengo la idea", "Ya vendí alguna vez"… */
  startingPoint?: string;
  /** "Personas", "Negocios" or "Ambos". */
  payer?: string;
  /** Who exactly, in the person's words. */
  payerDetail?: string;
  /** Null when the mode was already known and the question was skipped. */
  mode: ArtieChatMode | null;
  /** Label of the weekly-hours option, '' when none was picked. */
  hours: string;
  /** YYYY-MM-DD, '' when no date was set. */
  date: string;
  /** Answers saved by the earlier one-page form, still in chat histories. */
  client?: string;
  done?: string[];
}

export type ArtieProblemChoice = 'create' | 'focus' | 'edit';

/** `improving`: the person chose "Seguir mejorándolo" and Artie adjusts it. */
export type ArtieCreationStatus =
  | 'improving'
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
