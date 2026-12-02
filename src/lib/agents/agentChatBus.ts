'use client';

import type { AgentProject } from '~/lib/agents/agentProject';
import type { ArtieChatMode } from '~/lib/agents/artieActions';

/**
 * What a conversation is about. It drives three things: the badge shown in the
 * chat history, the session thread the agents keep on the n8n side, and (once
 * the embeddings work lands) which documents the RAG step is allowed to read.
 */
export type AgentChatScope =
  | { kind: 'general' }
  | { kind: 'course'; id: number; title: string }
  | {
      kind: 'project';
      id: number;
      title: string;
      /**
       * Disambiguates the id when it collides between `guidedProjects` and
       * `projects` (independent serial sequences). Absent means "resolve as
       * a guided project first, like every conversation before this field
       * existed" — never a security boundary on its own, since the chat
       * route still re-checks enrollment/ownership server-side.
       */
      source?: 'guided' | 'user';
    };

export const GENERAL_SCOPE: AgentChatScope = { kind: 'general' };

/** A call to action rendered as a button under an agent message. */
export interface AgentChatAction {
  label: string;
  /** Secondary line under the label, e.g. where the button leads. */
  hint?: string;
  href: string;
}

/**
 * An idea typed in one of the big idea boxes (landing, `/proyectos`). The
 * chat opens on a fresh general conversation with Artie and sends it as the
 * first message, flagged as coming from the main entry.
 */
export interface AgentChatIdeaSeed {
  /** What the person wrote, shown as their first message. */
  idea: string;
  /** Text read from attached files, sent to Artie but not shown in full. */
  details?: string;
  /** Mode picked in the idea box; null makes Artie ask for it. */
  mode: ArtieChatMode | null;
}

export interface AgentChatOpenRequest {
  scope: AgentChatScope;
  /**
   * Opening line, shown in place of the generic welcome menu. Optional only
   * for idea requests, which open on the person's own message instead.
   */
  greeting?: string;
  /** Sends this idea as the first message instead of showing a greeting. */
  idea?: AgentChatIdeaSeed;
  /** Optional button shown under the greeting. */
  action?: AgentChatAction;
  /**
   * Objectives tree for callers that open the chat from a route which mounts
   * the widget without a project — the wizard's "Guardar Proyecto", above all.
   * It may start empty: the widget refreshes it from the project itself, so
   * objectives and activities appear as they are created.
   */
  project?: AgentProject;
}

const EVENT_NAME = 'artiefy:agent-chat-open';

/**
 * Asks the globally mounted chat widget to open a fresh conversation.
 *
 * A DOM event rather than a context provider: the widget is mounted once at the
 * app root by `GlobalAgentChat`, while the callers are scattered across
 * unrelated subtrees, and the widget can be portalled into a
 * picture-in-picture window where a React context would not reach it.
 */
export function openAgentChatFor(request: AgentChatOpenRequest): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(
    new CustomEvent<AgentChatOpenRequest>(EVENT_NAME, { detail: request })
  );
}

/**
 * Opens the Coach on a project the learner has just saved from the wizard.
 *
 * The wizard deliberately stays open on its next step, so this is the whole
 * handoff: one new conversation named after the project, carrying its (still
 * empty) objectives tree so the widget can follow it as the remaining steps
 * fill it in.
 *
 * `source: 'user'` names the `projects` table, not the `type` column — a
 * project created inside a course is a row there too, so the course wizard and
 * the standalone "+ Nuevo proyecto" flow open the chat identically.
 */
export function openCoachChatForNewProject(project: {
  id: number;
  title?: string;
}): void {
  const title = project.title?.trim() ?? '';
  const name = title || 'tu proyecto';

  openAgentChatFor({
    scope: { kind: 'project', id: project.id, title: name, source: 'user' },
    greeting: `¡Listo! Soy tu Coach y te acompaño en "${name}". Aquí verás los objetivos y las actividades a medida que se vayan creando. ¿Seguimos armándolo juntos?`,
    project: { id: project.id, title: name, source: 'user', objectives: [] },
  });
}

const GENERATED_PROJECT_GREETINGS: Record<
  'guided' | 'copilot',
  (name: string, hasObjectives: boolean) => string
> = {
  guided: (name) =>
    `¡Tu proyecto "${name}" ya está creado! Vamos en modo Guiado: yo te enseño y tú tomas las decisiones. Ya tienes el problema, la justificación y el objetivo general. Ahora armemos juntos los objetivos específicos: ¿qué resultados concretos quieres lograr con tu proyecto? Escríbeme una primera idea y la pulimos.`,
  copilot: (name, hasObjectives) =>
    hasObjectives
      ? `¡Tu proyecto "${name}" ya está creado! Vamos en modo Copiloto: te dejé un primer borrador de objetivos y actividades, que ves en el panel del proyecto. Revisémoslo juntos: abre cualquier actividad para trabajarla conmigo, o dime qué quieres ajustar.`
      : `¡Tu proyecto "${name}" ya está creado! Vamos en modo Copiloto: todavía no tiene objetivos ni actividades. Dime "propónme un borrador" y armamos la primera versión juntos.`,
};

/**
 * Opens the Coach on a project generated in the background from the mode
 * chooser's idea. Same fresh conversation as `openCoachChatForNewProject`,
 * with a greeting tuned to the mode and a button to the project itself.
 */
export function openCoachChatForGeneratedProject(project: {
  id: number;
  title: string;
  mode: 'guided' | 'copilot';
  href: string;
  hasObjectives: boolean;
}): void {
  const name = project.title.trim() || 'tu proyecto';

  openAgentChatFor({
    scope: { kind: 'project', id: project.id, title: name, source: 'user' },
    greeting: GENERATED_PROJECT_GREETINGS[project.mode](
      name,
      project.hasObjectives
    ),
    action: {
      label: 'Tu proyecto ha sido creado',
      hint: 'Ver el detalle del proyecto',
      href: project.href,
    },
    project: { id: project.id, title: name, source: 'user', objectives: [] },
  });
}

/**
 * The idea boxes on the landing and on `/proyectos`: instead of a modal, the
 * chat opens docked on the right in a fresh conversation with Artie and the
 * idea goes out as its first message. Artie then asks its questions there.
 */
export function openAgentChatWithIdea(seed: AgentChatIdeaSeed): void {
  const idea = seed.idea.trim();
  if (!idea) return;

  openAgentChatFor({
    scope: GENERAL_SCOPE,
    idea: { ...seed, idea, details: seed.details?.trim() ?? '' },
  });
}

/** Returns the unsubscribe function, ready to be a `useEffect` cleanup. */
export function subscribeToAgentChat(
  handler: (request: AgentChatOpenRequest) => void
): () => void {
  const listener = (event: Event) => {
    handler((event as CustomEvent<AgentChatOpenRequest>).detail);
  };

  window.addEventListener(EVENT_NAME, listener);
  return () => window.removeEventListener(EVENT_NAME, listener);
}

/** Badge shown next to a scoped conversation in the history list. */
export function scopeBadge(
  scope: AgentChatScope
): { label: string; color: string } | null {
  switch (scope.kind) {
    case 'project':
      return { label: 'Proyecto', color: '#32C8B4' };
    case 'course':
      return { label: 'Curso', color: '#FBBD23' };
    default:
      return null;
  }
}
