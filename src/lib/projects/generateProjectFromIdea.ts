'use client';

import type { ProjectAiSeed } from '~/components/projects/Modals/ProjectModeChooser';
import { showProjectGenerationToast } from '~/components/projects/ProjectGenerationToast';
import {
  type GenerateContentOptions,
  requestGeneratedContent,
} from '~/hooks/useGenerateContent';
import { openCoachChatForGeneratedProject } from '~/lib/agents/agentChatBus';
import { rememberProjectMode } from '~/lib/agents/projectMode';
import { ensureCanCreateProject } from '~/lib/projects/ensureCanCreateProject';
import {
  AI_MODE_DESCRIPTION_GUIDE,
  cleanGeneratedTitle,
  dedupeRequirements,
  normalizeRequirementLine,
} from '~/lib/projects/projectAiText';

interface GenerateProjectOptions {
  seed: ProjectAiSeed;
  /** Set when the project is created from a course page. */
  courseId?: number;
  /** Runs once the project row exists, e.g. to refresh a project list. */
  onCreated?: (projectId: number) => void;
}

interface GeneratedObjective {
  title: string;
  activities: string[];
}

interface Category {
  id: number;
  name: string;
  description?: string | null;
}

/**
 * The server draws the project's cover in the background after creating it
 * (about 10-40 s). The list is refreshed again once it lands.
 */
const COVER_POLL_INTERVAL_MS = 6000;
const COVER_POLL_ATTEMPTS = 15;

async function refreshWhenCoverIsReady(
  projectId: number,
  onReady: (projectId: number) => void
) {
  for (let attempt = 0; attempt < COVER_POLL_ATTEMPTS; attempt++) {
    await new Promise((resolve) => setTimeout(resolve, COVER_POLL_INTERVAL_MS));
    try {
      const response = await fetch(`/api/projects/${projectId}`);
      if (!response.ok) return;
      const project = (await response.json()) as {
        coverImageKey?: string | null;
      };
      if (project.coverImageKey) {
        onReady(projectId);
        return;
      }
    } catch {
      return;
    }
  }
}

/** The wizard's own default for a project a single learner owns. */
const PROJECT_TYPE = 'Individual';
const MAX_OBJECTIVES = 5;
const MAX_ACTIVITIES_PER_OBJECTIVE = 4;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const normalizeText = (value: string) =>
  value.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

/** One field; an empty string means the generator failed for it. */
async function generateField(options: GenerateContentOptions) {
  try {
    return (await requestGeneratedContent(options)).trim();
  } catch (error) {
    console.error(`[project generation] ${options.type} failed:`, error);
    return '';
  }
}

/**
 * Words that say nothing about the subject: Spanish connectors plus the
 * boilerplate every category description repeats ("Cursos relacionados
 * con…"). Matching on them is what once filed a recycling app under
 * "Cosmetología", whose description happens to contain "para".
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

/** Used when no category shares a word with the project. */
const FALLBACK_CATEGORY = 'tecnologia';

/**
 * Picks the category that shares the most whole words with the project, the
 * name weighing more than the description. Deterministic on purpose: the n8n
 * generator only knows how to write text fields, not how to choose from a
 * list.
 */
async function pickCategoryId(text: string): Promise<number | undefined> {
  try {
    const response = await fetch('/api/categories');
    if (!response.ok) return undefined;
    const data = (await response.json()) as unknown;
    if (!Array.isArray(data)) return undefined;

    const categories = data.filter(
      (item): item is Category =>
        isRecord(item) &&
        typeof item.id === 'number' &&
        typeof item.name === 'string'
    );
    if (categories.length === 0) return undefined;

    const projectWords = tokensOf(text);
    const fallback =
      categories.find(
        (category) => normalizeText(category.name) === FALLBACK_CATEGORY
      ) ?? categories[0]!;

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

function extractJson(content: string): unknown {
  const start = content.search(/[[{]/);
  if (start === -1) return null;
  const end = Math.max(content.lastIndexOf('}'), content.lastIndexOf(']'));
  if (end <= start) return null;
  try {
    return JSON.parse(content.slice(start, end + 1)) as unknown;
  } catch {
    return null;
  }
}

function textOf(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  if (!isRecord(value)) return '';
  for (const key of ['title', 'description', 'name', 'objetivo']) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim()) {
      return candidate.trim();
    }
  }
  return '';
}

function objectivesFromJson(payload: unknown): GeneratedObjective[] {
  const list = Array.isArray(payload)
    ? payload
    : isRecord(payload)
      ? (payload.objetivos ??
        payload.objetivosEsp ??
        payload.objetivos_especificos)
      : null;
  if (!Array.isArray(list)) return [];

  return list
    .map((item) => {
      const rawActivities = isRecord(item)
        ? (item.activities ?? item.actividades)
        : null;
      return {
        title: textOf(item),
        activities: Array.isArray(rawActivities)
          ? rawActivities.map(textOf).filter(Boolean)
          : [],
      };
    })
    .filter((objective) => objective.title);
}

/**
 * Reads the generator's objectives, which come back either as the JSON the
 * prompt asks for or flattened by `requestGeneratedContent` into
 * "Objetivo 1: …" / "Actividad: …" lines.
 */
function parseObjectives(content: string): GeneratedObjective[] {
  const fromJson = objectivesFromJson(extractJson(content));
  const objectives: GeneratedObjective[] = fromJson.length ? fromJson : [];

  if (objectives.length === 0) {
    let current: GeneratedObjective | null = null;
    for (const rawLine of content.split('\n')) {
      const line = rawLine.replace(/^[-*•\s]+/u, '').trim();
      if (!line) continue;

      const activity = /^(?:actividad|tarea)\s*\d*\s*[:.)-]?\s*(.+)$/iu.exec(
        line
      );
      if (activity) {
        current?.activities.push(activity[1]!.trim());
        continue;
      }

      const objective = /^objetivo\s*\d*\s*[:.)-]?\s*(.+)$/iu.exec(line);
      if (objective) {
        current = { title: objective[1]!.trim(), activities: [] };
        objectives.push(current);
      }
    }
  }

  return objectives.slice(0, MAX_OBJECTIVES).map((objective) => ({
    title: objective.title,
    activities: objective.activities.slice(0, MAX_ACTIVITIES_PER_OBJECTIVE),
  }));
}

/**
 * Builds a whole project from the mode chooser's idea without keeping any
 * screen open: every step runs here, outside React, and reports into one
 * corner toast. Once saved, the Coach opens on it in a fresh conversation
 * whose greeting and behaviour follow the chosen mode.
 *
 * Guided leaves the objectives for the learner to write with the Coach;
 * Copilot also drafts the objectives and their activities.
 */
export async function generateProjectFromIdea(
  options: GenerateProjectOptions
): Promise<void> {
  const { seed, courseId, onCreated } = options;

  // Checked again here, before any AI call: the chooser may have sat open
  // while the plan expired, and a refused save would waste the whole run.
  if (!(await ensureCanCreateProject())) return;
  const mode = seed.mode === 'copilot' ? 'copilot' : 'guided';
  const draftsObjectives = mode === 'copilot';
  const toastId = `project-generation-${Date.now()}`;

  // Title, description, problem, justification, general objective,
  // requirements and the save itself; Copilot adds the objectives.
  const totalSteps = draftsObjectives ? 8 : 7;
  let doneSteps = 0;
  let label = 'Pensando un buen título…';

  const report = () =>
    showProjectGenerationToast(toastId, {
      status: 'running',
      label,
      progress: Math.max(4, Math.round((doneSteps / totalSteps) * 100)),
    });
  const advance = () => {
    doneSteps += 1;
    report();
  };

  report();

  const ideaContext = seed.details
    ? `Idea: "${seed.idea}". Detalles: "${seed.details}".`
    : `Idea: "${seed.idea}".`;

  const rawTitle = await generateField({
    type: 'titulo',
    prompt: `${ideaContext} Genera un título claro, atractivo y profesional (máximo 8 palabras) para un proyecto estudiantil basado en esta idea. Solo responde con el título, sin comillas ni explicaciones.`,
    existingText: seed.idea,
    titulo: seed.idea,
    descripcion: seed.details,
  });
  const title = (rawTitle && cleanGeneratedTitle(rawTitle)) || seed.idea;
  label = 'Escribiendo la descripción…';
  advance();

  const description =
    (await generateField({
      type: 'descripcion',
      prompt: `Genera una descripción BREVE (120-150 palabras, un párrafo) para un proyecto estudiantil titulado "${title}". ${ideaContext} ${AI_MODE_DESCRIPTION_GUIDE[mode]} Describe desde la perspectiva del ESTUDIANTE: qué problema va a resolver, qué va a crear, qué habilidades aplicará y quién se beneficiará. Usa lenguaje directo y motivador. Solo responde con la descripción, sin títulos.`,
      titulo: title,
      descripcion: seed.details,
    })) ||
    seed.details ||
    seed.idea;
  label = draftsObjectives
    ? 'Definiendo el problema, los objetivos y las actividades…'
    : 'Definiendo el problema, la justificación y el objetivo general…';
  advance();

  // Picked from what the learner wrote plus the title. Not from the generated
  // description: the Copilot guide makes it mention "inteligencia artificial",
  // which filed a recycling app under that category. It loads while the
  // remaining fields are written.
  const categoryPromise = pickCategoryId(
    `${seed.idea} ${seed.details} ${title}`
  );

  const context = `Título: ${title}\nDescripción: ${description}`;
  const fieldBase = { titulo: title, descripcion: description };
  const tracked = <T>(promise: Promise<T>) =>
    promise.then((value) => {
      advance();
      return value;
    });

  // Independent of each other: run together so the wait is one call long.
  const [
    planteamiento,
    justificacion,
    objetivoGeneral,
    requirementsText,
    objectivesText,
  ] = await Promise.all([
    tracked(
      generateField({
        ...fieldBase,
        type: 'problema',
        prompt: `Genera un problema claro y conciso para un proyecto educativo. Contexto del proyecto: "${context}". Responde solo con el problema.`,
      })
    ),
    tracked(
      generateField({
        ...fieldBase,
        type: 'justificacion',
        prompt: `Redacta la justificación de este proyecto estudiantil en un párrafo de 80 a 120 palabras: por qué es importante y a quién beneficia.\n\n${context}\n\nResponde solo con la justificación.`,
      })
    ),
    tracked(
      generateField({
        ...fieldBase,
        type: 'objetivoGen',
        prompt: `Redacta el objetivo general de este proyecto estudiantil en una sola oración que empiece con un verbo en infinitivo.\n\n${context}\n\nResponde solo con el objetivo general.`,
      })
    ),
    tracked(
      generateField({
        ...fieldBase,
        type: 'requisitos',
        prompt: `Genera una lista de requisitos tecnicos y funcionales para un proyecto educativo, basandote en el contexto.\n\n${context}\n\nResponde solo con la lista de requisitos, uno por linea.`,
      })
    ),
    draftsObjectives
      ? tracked(
          generateField({
            ...fieldBase,
            type: 'objetivosEsp',
            prompt: `Genera entre 3 y 5 objetivos especificos para este proyecto y, para cada objetivo, 2 a 3 actividades claras y medibles.\n\n${context}\n\nDevuelve SOLO JSON válido con este formato:\n{"objetivos":[{"title":"Objetivo 1","activities":[{"title":"Actividad 1"}]}]}`,
          })
        )
      : Promise.resolve(''),
  ]);

  const requirements = dedupeRequirements(
    requirementsText.split('\n').map(normalizeRequirementLine).filter(Boolean)
  );
  const objectives = objectivesText ? parseObjectives(objectivesText) : [];
  const categoryId = await categoryPromise;

  label = 'Guardando tu proyecto…';
  report();

  // A field the AI could not write stays empty: the lenient draft save keeps
  // the project instead of failing it, and the learner fills the gap later.
  const isComplete = Boolean(
    planteamiento && justificacion && objetivoGeneral && categoryId
  );

  let projectId: number | undefined;
  try {
    const response = await fetch(
      isComplete ? '/api/projects' : '/api/projects?draft=true',
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: title,
          description,
          planteamiento,
          justificacion,
          objetivo_general: objetivoGeneral,
          requirements: JSON.stringify(requirements),
          type_project: PROJECT_TYPE,
          categoryId,
          courseId,
          objetivos_especificos: objectives.map((objective, index) => ({
            id: `generated_${index}`,
            title: objective.title,
            activities: objective.activities,
          })),
        }),
      }
    );

    if (!response.ok) {
      // 403 is the subscription gate: its message says why, and retrying
      // would only be refused again.
      const refusal =
        response.status === 403
          ? ((await response.json().catch(() => null)) as {
              error?: string;
            } | null)
          : null;
      showProjectGenerationToast(toastId, {
        status: 'error',
        message:
          response.status === 401
            ? 'Inicia sesión para crear tu proyecto.'
            : (refusal?.error ?? 'No se pudo guardar. Inténtalo de nuevo.'),
        onRetry:
          response.status === 401 || response.status === 403
            ? undefined
            : () => void generateProjectFromIdea(options),
      });
      return;
    }

    const data = (await response.json()) as { id?: unknown };
    projectId = typeof data.id === 'number' ? data.id : undefined;
  } catch (error) {
    console.error('[project generation] save failed:', error);
  }

  if (!projectId) {
    showProjectGenerationToast(toastId, {
      status: 'error',
      message: 'No se pudo guardar. Inténtalo de nuevo.',
      onRetry: () => void generateProjectFromIdea(options),
    });
    return;
  }

  showProjectGenerationToast(toastId, { status: 'done', title });
  rememberProjectMode(projectId, mode);
  onCreated?.(projectId);
  if (onCreated) void refreshWhenCoverIsReady(projectId, onCreated);

  openCoachChatForGeneratedProject({
    id: projectId,
    title,
    mode,
    hasObjectives: objectives.length > 0,
    href: courseId
      ? `/estudiantes/cursos/${courseId}?projectId=${projectId}&view=projects`
      : // The project's own detail page, the one its cards open everywhere.
        `/proyectos/${projectId}`,
  });
}
