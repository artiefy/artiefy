'use client';

import type {
  ArtieChatMode,
  ArtieProjectDraft,
} from '~/lib/agents/artieActions';
import { rememberProjectMode } from '~/lib/agents/projectMode';
import { ensureCanCreateProject } from '~/lib/projects/ensureCanCreateProject';

/** What the `crear_proyecto` card shows once the attempt settles. */
export type ArtieCreationResult =
  | { status: 'done'; projectId: number; title: string; href: string }
  | { status: 'needs_account' }
  | { status: 'blocked'; message: string }
  | { status: 'error'; message: string };

interface CreatedProjectRecord {
  projectId: number;
  title: string;
}

/**
 * Projects already created from a chat card, keyed by conversation, message
 * and action. It is what keeps a card from creating its project twice: a
 * reload, a reopened conversation or a second click all find the record and
 * reuse the project instead of posting again.
 */
const CREATED_STORAGE_KEY = 'artiefy.artie-created-projects';
const MAX_CREATED_RECORDS = 50;

/** Attempts still travelling, so a double click shares one request. */
const inFlight = new Map<string, Promise<ArtieCreationResult>>();

/**
 * The project's own detail page, the same one its cards open everywhere
 * else; from there the owner enters the workspace with "Trabajar".
 */
export const artieProjectHref = (projectId: number) =>
  `/proyectos/${projectId}`;

export const isArtieCreationInFlight = (key: string) => inFlight.has(key);

function readCreatedRecords(): Record<string, CreatedProjectRecord> {
  try {
    const raw = window.localStorage.getItem(CREATED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object'
      ? (parsed as Record<string, CreatedProjectRecord>)
      : {};
  } catch {
    return {};
  }
}

export function readArtieCreatedProject(
  key: string
): CreatedProjectRecord | null {
  const record = readCreatedRecords()[key];
  return record && typeof record.projectId === 'number' ? record : null;
}

function rememberCreatedProject(key: string, record: CreatedProjectRecord) {
  try {
    const entries = Object.entries(readCreatedRecords()).filter(
      ([existing]) => existing !== key
    );
    entries.push([key, record]);
    window.localStorage.setItem(
      CREATED_STORAGE_KEY,
      JSON.stringify(Object.fromEntries(entries.slice(-MAX_CREATED_RECORDS)))
    );
  } catch {
    // Storage blocked: the card state in the chat history still guards it.
  }
}

interface Category {
  id: number;
  name: string;
  description?: string | null;
}

const normalizeText = (value: string) =>
  value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

/**
 * Words that say nothing about the subject. Same list and scoring as the
 * idea generator (`generateProjectFromIdea`), so both paths file a project
 * under the same category.
 */
const STOPWORDS = new Set([
  'and',
  'area',
  'categoria',
  'como',
  'con',
  'curso',
  'cursos',
  'del',
  'desde',
  'dirigido',
  'donde',
  'educacion',
  'entre',
  'esta',
  'este',
  'for',
  'las',
  'los',
  'mas',
  'mis',
  'muy',
  'para',
  'pero',
  'por',
  'programa',
  'programas',
  'que',
  'relacionada',
  'relacionadas',
  'relacionado',
  'relacionados',
  'sobre',
  'son',
  'sus',
  'the',
  'tiene',
  'tipo',
  'todo',
  'una',
  'unas',
  'uno',
  'unos',
]);

const tokensOf = (value: string) =>
  new Set(
    normalizeText(value)
      .split(/[^a-z0-9]+/)
      .filter((word) => word.length >= 3 && !STOPWORDS.has(word))
  );

const FALLBACK_CATEGORY = 'tecnologia';

async function pickCategoryId(text: string): Promise<number | undefined> {
  try {
    const response = await fetch('/api/categories');
    if (!response.ok) return undefined;
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) return undefined;

    const categories = (data as unknown[]).filter(
      (item): item is Category =>
        typeof item === 'object' &&
        item !== null &&
        typeof (item as Category).id === 'number' &&
        typeof (item as Category).name === 'string'
    );
    const fallback =
      categories.find(
        (category) => normalizeText(category.name) === FALLBACK_CATEGORY
      ) ?? categories[0];
    if (!fallback) return undefined;

    const projectWords = tokensOf(text);
    let best = fallback;
    let bestScore = 0;
    for (const category of categories) {
      let score = 0;
      for (const word of tokensOf(category.name)) {
        if (projectWords.has(word)) score += 3;
      }
      for (const word of tokensOf(category.description ?? '')) {
        if (projectWords.has(word)) score += 1;
      }
      if (score > bestScore) {
        best = category;
        bestScore = score;
      }
    }
    return best.id;
  } catch {
    return undefined;
  }
}

const toChatMode = (
  draft: ArtieProjectDraft,
  fallback: ArtieChatMode | null
): ArtieChatMode =>
  draft.modo === 'Copiloto'
    ? 'copilot'
    : draft.modo === 'Guiado'
      ? 'guided'
      : (fallback ?? 'guided');

async function postProject(
  draft: ArtieProjectDraft,
  key: string,
  fallbackMode: ArtieChatMode | null
): Promise<ArtieCreationResult> {
  // The server re-checks on save; asking first explains a refusal (with a
  // link to the plans) before anything is posted.
  if (!(await ensureCanCreateProject())) {
    return {
      status: 'blocked',
      message: 'Tu plan actual no te deja crear más proyectos por ahora.',
    };
  }

  const mode = toChatMode(draft, fallbackMode);
  const categoryId = await pickCategoryId(
    `${draft.titulo} ${draft.problema} ${draft.cliente}`
  );

  // The server re-parses the draft, checks its structure and lays out the
  // schedule; the browser only says which card it came from.
  let response: Response;
  try {
    response = await fetch('/api/projects/artie', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ draft, categoryId, mode }),
    });
  } catch {
    return {
      status: 'error',
      message: 'No pudimos conectar para crear tu proyecto.',
    };
  }

  if (response.status === 401) return { status: 'needs_account' };

  if (!response.ok) {
    const data = (await response.json().catch(() => null)) as {
      error?: string;
      issues?: unknown;
    } | null;
    if (response.status === 403) {
      return {
        status: 'blocked',
        message:
          data?.error ?? 'Tu plan actual no te deja crear más proyectos.',
      };
    }
    // The chat already sends a broken plan back to Artie; this only happens
    // when Artie could not fix it, so the card says what is still wrong.
    if (response.status === 422 && Array.isArray(data?.issues)) {
      const issues = data.issues.filter(
        (issue): issue is string => typeof issue === 'string'
      );
      return {
        status: 'error',
        message: `Pídele a Artie que ajuste el plan: ${issues.join(' ')}`,
      };
    }
    return { status: 'error', message: 'No se pudo guardar tu proyecto.' };
  }

  const data = (await response.json().catch(() => null)) as {
    id?: unknown;
  } | null;
  const projectId = typeof data?.id === 'number' ? data.id : null;
  if (projectId === null) {
    return { status: 'error', message: 'No se pudo guardar tu proyecto.' };
  }

  rememberCreatedProject(key, { projectId, title: draft.titulo });
  rememberProjectMode(projectId, mode);

  return {
    status: 'done',
    projectId,
    title: draft.titulo,
    href: artieProjectHref(projectId),
  };
}

/**
 * Creates the project Artie drafted in the chat through
 * `POST /api/projects/artie`, behind the same plan gate as every other
 * creation path. `key`
 * identifies the card: a project already created for it is returned as is,
 * and a second call while the first is still running shares its request.
 */
export function createProjectFromArtie(
  draft: ArtieProjectDraft,
  options: { key: string; fallbackMode: ArtieChatMode | null }
): Promise<ArtieCreationResult> {
  const { key, fallbackMode } = options;

  const existing = readArtieCreatedProject(key);
  if (existing) {
    return Promise.resolve({
      status: 'done',
      projectId: existing.projectId,
      title: existing.title,
      href: artieProjectHref(existing.projectId),
    });
  }

  const running = inFlight.get(key);
  if (running) return running;

  const attempt = postProject(draft, key, fallbackMode).finally(() => {
    inFlight.delete(key);
  });
  inFlight.set(key, attempt);
  return attempt;
}
