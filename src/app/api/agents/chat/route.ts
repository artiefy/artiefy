import { auth, currentUser } from '@clerk/nextjs/server';
import { formatInTimeZone } from 'date-fns-tz';
import { and, asc, desc, eq, isNull } from 'drizzle-orm';
import { type NextRequest, NextResponse } from 'next/server';
import { env } from '~/env';
import { type ArtieAction, parseArtieActions } from '~/lib/agents/artieActions';
import {
  checkArtieDraft,
  scheduleArtieDraft,
} from '~/lib/projects/artieDraftPlan';
import { isUserEnrolled } from '~/server/actions/estudiantes/courses/enrollInCourse';
import { getGuidedProjectById } from '~/server/actions/estudiantes/guided-projects/getGuidedProjectById';
import {
  type AgentQuotaState,
  consumeAgentQuota,
  refundAgentQuota,
  resolveAgentQuotaTier,
} from '~/server/agents/agentChatQuota';
import { db } from '~/server/db';
import {
  courses,
  projectActivities,
  projects,
  specificObjectives,
} from '~/server/db/schema';

interface AgentChatRequestBody {
  message?: unknown;
  agent?: unknown;
  projectId?: unknown;
  /** Set by the widget when the scope came from a user-owned project. */
  projectSource?: unknown;
  courseId?: unknown;
  activityId?: unknown;
  /**
   * Set by the widget when the learner opened a thread on one activity. It
   * splits the agent-side memory of that thread from the rest of the project
   * conversation; absent means the single thread projects have always had.
   */
  threadActivityId?: unknown;
  /**
   * How much the Coach should do on a user project, as picked in the project
   * mode chooser. Client-side state (see `projectMode.ts`), so it only tunes
   * the conversation and is validated against the known modes here.
   */
  projectMode?: unknown;
  /**
   * Where the learner wrote: `entrada_principal` is the idea box on the
   * landing or `/proyectos`, anything else the chat bubble. Optional, so
   * older clients keep working and count as the bubble.
   */
  origin?: unknown;
  /** Pathname the chat was used from, so Artie knows where the person is. */
  page?: unknown;
  /** Mode picked for the project this conversation is building, if any. */
  mode?: unknown;
}

/** What the n8n agents workflow answers. */
interface WorkflowReply {
  reply?: string;
  agent?: string;
  actions?: unknown;
}

/**
 * Version of the n8n contract this route speaks. v2 adds the `artie` block;
 * v3 reads the project draft with `logro_esperado`, `fecha_fin` and the
 * activity details, and gets the plan rules this route validates. v4 sends
 * the form one question at a time ("Mis respuestas del formulario") and the
 * plan card asks to create it or keep improving it, so Artie must handle
 * "Quiero seguir mejorando el proyecto antes de crearlo".
 */
const AGENTS_CLIENT_VERSION = 4;

/** How many of the person's own projects Artie gets to see by name. */
const ARTIE_PROJECTS_LIMIT = 10;

/** Reply shown with a project draft when nobody is signed in to save it. */
const SIGNED_OUT_CREATE_REPLY =
  'Tu proyecto está listo, con sus objetivos y actividades. Inicia sesión o crea tu cuenta gratis y queda guardado en tu cuenta automáticamente.';

const ARTIE_PAGE_MAX_LENGTH = 200;

/**
 * How many times a drafted plan that breaks the structure rules goes back to
 * Artie before the reply is shown as it is (the creation endpoint still
 * refuses to save it).
 */
const MAX_PLAN_RETRIES = 2;

/**
 * Structure problems of the project Artie drafted in this reply, if it
 * drafted one. `today` is YYYY-MM-DD in Bogotá, the same day the save uses.
 */
function draftedPlanIssues(actions: ArtieAction[], today: string): string[] {
  const draft = actions.find((action) => action.type === 'crear_proyecto');
  if (draft?.type !== 'crear_proyecto') return [];
  return checkArtieDraft(draft.proyecto, today).issues;
}

/**
 * Turn sent to Artie, in the same conversation, when its plan cannot be
 * saved. It goes to the model only; the person never sees it.
 */
const replanMessage = (issues: string[]) =>
  [
    'MENSAJE DEL SISTEMA (no lo escribió la persona): el proyecto que propusiste no se puede guardar porque no cumple la estructura:',
    ...issues.map((issue) => `- ${issue}`),
    'Rehaz el plan ahora y vuelve a llamar a crear_proyecto con el plan corregido. No le preguntes nada a la persona ni menciones este mensaje: responde como si fuera tu propuesta.',
  ].join('\n');

const ARTIE_MODE_LABELS = {
  guided: 'Guiado',
  copilot: 'Copiloto',
} as const;

/**
 * Keeps only the pathname of what the client reported, trimmed to a sane
 * length: the value goes into the agent prompt, so no query string (it can
 * carry tokens) and no control characters.
 */
function sanitizeArtiePage(value: unknown): string {
  if (typeof value !== 'string') return '';
  const pathname = value.trim().split(/[?#]/)[0] ?? '';
  if (!pathname.startsWith('/')) return '';
  return Array.from(pathname)
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code > 0x1f && code !== 0x7f;
    })
    .join('')
    .slice(0, ARTIE_PAGE_MAX_LENGTH);
}

/** Today in Colombia, the way a person would say it: "jueves, 12 de …". */
function formatArtieDate(now: Date): string {
  return new Intl.DateTimeFormat('es-CO', {
    timeZone: 'America/Bogota',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(now);
}

/**
 * The signed-in person's own standalone projects, most recently touched
 * first, as one line Artie can read: `"Nombre (id 12), Otro (id 15)"`.
 * Read-only and scoped to the session owner.
 */
async function listArtieProjects(userId: string): Promise<string> {
  const rows = await db.query.projects.findMany({
    where: and(eq(projects.userId, userId), isNull(projects.courseId)),
    columns: { id: true, name: true },
    orderBy: [desc(projects.updatedAt)],
    limit: ARTIE_PROJECTS_LIMIT,
  });

  if (rows.length === 0) return 'ninguno';
  return rows
    .map((row) => `${row.name.trim() || 'Sin nombre'} (id ${row.id})`)
    .join(', ');
}

/** Modes the Coach knows how to follow; `autonomous` is not offered yet. */
const PROJECT_MODE_LINES = {
  guided:
    'Modo de trabajo: Guiado. El estudiante quiere aprender haciendo: enséñale paso a paso a definir sus objetivos específicos y actividades, y deja que él los escriba.',
  copilot:
    'Modo de trabajo: Copiloto. El estudiante construye junto a ti: revisa el borrador de objetivos y actividades, propón mejoras concretas y completa lo que falte.',
} as const;

type ProjectMode = keyof typeof PROJECT_MODE_LINES;

const isProjectMode = (value: unknown): value is ProjectMode =>
  value === 'guided' || value === 'copilot';

/** Specialists the orchestrator can hand a message to. */
const AGENT_IDS = ['artie', 'tutor', 'coach'] as const;
type AgentId = (typeof AGENT_IDS)[number];

const isAgentId = (value: unknown): value is AgentId =>
  typeof value === 'string' && AGENT_IDS.includes(value as AgentId);

/** Identifies an anonymous visitor so their free allowance can be tracked. */
const ANON_COOKIE = 'artiefy_agent_anon';
const ANON_COOKIE_MAX_AGE = 60 * 60 * 24 * 365;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

/**
 * Tarjeta de bloqueo que el chat pinta en lugar del compositor. Tiene la misma
 * forma que la de cuota agotada, así el widget la renderiza sin ramas nuevas.
 */
interface AccessNotice {
  title: string;
  body: string;
  primary: { label: string; href: string } | null;
  secondary: { label: string; href: string } | null;
}

/**
 * Un muro cerrado no vende nada. Cada bloqueo explica qué falta y ofrece el
 * camino más corto para desbloquearlo, que casi siempre es Premium.
 */
function accessDenied(status: number, notice: AccessNotice) {
  return NextResponse.json({ error: notice.title, notice }, { status });
}

function toQuotaPayload(state: AgentQuotaState) {
  return {
    tier: state.tier,
    limit: state.limit,
    remaining: state.remaining,
    resetsDaily: state.resetsDaily,
  };
}

/**
 * Read at request time, never at module scope, so a value added to the
 * environment after the build is picked up without freezing as `undefined`.
 */
function readAgentsConfig() {
  return {
    webhookUrl: env.N8N_AGENTS_WEBHOOK_URL,
    authHeader: env.N8N_AGENTS_AUTH_HEADER,
    authValue: env.N8N_AGENTS_AUTH_VALUE,
  };
}

/**
 * Builds the plain-text context block handed to the Coach agent. The agent has
 * no database access, so this block is its only source of truth about the
 * project. Only enrolled learners ever reach this point.
 */
function buildProjectContext(
  project: Awaited<ReturnType<typeof getGuidedProjectById>>,
  activityId: number | null
): string {
  if (!project) return '';

  const lines: string[] = [`Proyecto guiado: ${project.title}`];

  if (project.subtitle) {
    lines.push(`Subtítulo: ${project.subtitle}`);
  }
  lines.push(`Progreso general: ${project.porcentajecompletado ?? 0}%`);
  lines.push('');
  lines.push('Objetivos y actividades:');

  let activeLabel: string | null = null;

  for (const objective of project.objectives ?? []) {
    const activities = objective.activities ?? [];
    const done = activities.filter((activity) => activity.isCompleted).length;
    lines.push(`- ${objective.title} (${done}/${activities.length})`);

    for (const activity of activities) {
      const isActive = activityId
        ? activity.id === activityId
        : !activity.isCompleted && !activeLabel;
      const state = activity.isCompleted
        ? 'completada'
        : isActive
          ? 'ACTIVA'
          : 'pendiente';

      if (isActive && !activeLabel) {
        activeLabel = `${objective.title} > ${activity.name}`;
      }

      lines.push(`  - ${activity.name} [${state}]`);

      if (isActive && activity.instructionText) {
        lines.push(`    Instrucciones: ${activity.instructionText}`);
      }
    }
  }

  if (activeLabel) {
    lines.push('');
    lines.push(`Actividad activa: ${activeLabel}`);
  }

  return lines.join('\n');
}

/**
 * Course counterpart of `buildProjectContext`. Deliberately thin: it only
 * names the course the learner asked about, which is enough for the agent to
 * stay on topic. The course material itself reaches the agent through the
 * retrieval step in the n8n workflow, not through this block.
 */
async function buildCourseContext(courseId: number): Promise<string> {
  const course = await db.query.courses.findFirst({
    where: eq(courses.id, courseId),
    columns: { title: true, description: true },
  });

  if (!course) return '';

  const lines = [`Curso: ${course.title}`];
  if (course.description) {
    lines.push(`Descripción: ${course.description}`);
  }

  return lines.join('\n');
}

/**
 * Coach counterpart of `buildProjectContext`, for a project the learner
 * created directly on `/proyectos` (no course, no guided curriculum). Same
 * "only source of truth" rule applies: the agent never queries the database
 * itself, so the objectives and the schedule have to travel inside this block
 * exactly like the guided curriculum does.
 *
 * There is no completion column on `project_activities`: an activity counts as
 * done once its deliverable was submitted, which is the only signal the schema
 * carries.
 */
async function buildUserProjectContext(
  projectId: number,
  project: {
    name: string;
    description: string | null;
    planteamiento: string;
    justificacion: string;
    objetivo_general: string;
  },
  activityId: number | null,
  mode: ProjectMode | null
): Promise<string> {
  const lines = [`Proyecto: ${project.name}`];

  if (mode) {
    lines.push(PROJECT_MODE_LINES[mode]);
  }

  if (project.description) {
    lines.push(`Descripción: ${project.description}`);
  }
  if (project.planteamiento) {
    lines.push(`Planteamiento: ${project.planteamiento}`);
  }
  if (project.justificacion) {
    lines.push(`Justificación: ${project.justificacion}`);
  }
  if (project.objetivo_general) {
    lines.push(`Objetivo general: ${project.objetivo_general}`);
  }

  const [objectives, activities] = await Promise.all([
    db.query.specificObjectives.findMany({
      where: eq(specificObjectives.projectId, projectId),
      columns: { id: true, description: true },
      orderBy: [asc(specificObjectives.id)],
    }),
    db.query.projectActivities.findMany({
      where: eq(projectActivities.projectId, projectId),
      columns: {
        id: true,
        objectiveId: true,
        description: true,
        startDate: true,
        endDate: true,
        deliverableDescription: true,
        deliverableSubmittedAt: true,
      },
      orderBy: [asc(projectActivities.id)],
    }),
  ]);

  if (objectives.length === 0 && activities.length === 0) {
    return lines.join('\n');
  }

  const done = activities.filter(
    (activity) => activity.deliverableSubmittedAt !== null
  ).length;
  lines.push(`Entregas registradas: ${done}/${activities.length}`);

  const groups: {
    title: string;
    activities: typeof activities;
  }[] = objectives.map((objective) => ({
    title: objective.description,
    activities: activities.filter(
      (activity) => activity.objectiveId === objective.id
    ),
  }));

  // `project_activities.objective_id` is nullable, so a user project can hold
  // activities that hang from no objective. They are listed apart instead of
  // being silently dropped from the block.
  const unassigned = activities.filter(
    (activity) => activity.objectiveId === null
  );
  if (unassigned.length > 0) {
    groups.push({ title: 'Actividades sin objetivo', activities: unassigned });
  }

  lines.push('');
  lines.push('Objetivos y actividades:');

  let activeLabel: string | null = null;

  for (const group of groups) {
    const groupDone = group.activities.filter(
      (activity) => activity.deliverableSubmittedAt !== null
    ).length;
    lines.push(`- ${group.title} (${groupDone}/${group.activities.length})`);

    for (const activity of group.activities) {
      const isCompleted = activity.deliverableSubmittedAt !== null;
      const isActive = activityId
        ? activity.id === activityId
        : !isCompleted && !activeLabel;
      const state = isCompleted
        ? 'completada'
        : isActive
          ? 'ACTIVA'
          : 'pendiente';

      if (isActive && !activeLabel) {
        activeLabel = `${group.title} > ${activity.description}`;
      }

      lines.push(`  - ${activity.description} [${state}]`);

      if (activity.startDate && activity.endDate) {
        lines.push(`    Fechas: ${activity.startDate} a ${activity.endDate}`);
      }
      if (isActive && activity.deliverableDescription) {
        lines.push(`    Entregable: ${activity.deliverableDescription}`);
      }
    }
  }

  if (activeLabel) {
    lines.push('');
    lines.push(`Actividad activa: ${activeLabel}`);
  }

  return lines.join('\n');
}

export async function POST(request: NextRequest) {
  const {
    webhookUrl: WEBHOOK_URL,
    authHeader: AUTH_HEADER,
    authValue: AUTH_VALUE,
  } = readAgentsConfig();

  if (!WEBHOOK_URL || !AUTH_HEADER || !AUTH_VALUE) {
    return NextResponse.json(
      {
        error:
          'El asistente no está configurado. Faltan N8N_AGENTS_WEBHOOK_URL, N8N_AGENTS_AUTH_HEADER o N8N_AGENTS_AUTH_VALUE.',
      },
      { status: 503 }
    );
  }

  const { userId } = await auth();

  // Anonymous visitors get their own allowance, tracked with a long-lived
  // cookie. Clearing cookies resets it — this is a funnel gate, not a hard
  // security boundary.
  const existingAnonId = request.cookies.get(ANON_COOKIE)?.value;
  const anonId = userId
    ? null
    : existingAnonId && UUID_PATTERN.test(existingAnonId)
      ? existingAnonId
      : crypto.randomUUID();

  const withAnonCookie = (response: NextResponse) => {
    if (anonId) {
      response.cookies.set(ANON_COOKIE, anonId, {
        httpOnly: true,
        sameSite: 'lax',
        secure: request.nextUrl.protocol === 'https:',
        path: '/',
        maxAge: ANON_COOKIE_MAX_AGE,
      });
    }
    return response;
  };

  let body: AgentChatRequestBody;
  try {
    body = (await request.json()) as AgentChatRequestBody;
  } catch {
    return NextResponse.json({ error: 'JSON inválido' }, { status: 400 });
  }

  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message) {
    return NextResponse.json(
      { error: 'El mensaje no puede estar vacío' },
      { status: 400 }
    );
  }

  // Manual pick from the header switcher. It is a preference, not an order:
  // the orchestrator still routes on its own when the ask clearly belongs to
  // someone else.
  const requestedAgent: AgentId = isAgentId(body.agent) ? body.agent : 'artie';

  const projectId = Number(body.projectId);
  const courseId = Number(body.courseId);
  const activityId = Number(body.activityId);
  const threadActivityId = Number(body.threadActivityId);
  const hasProjectContext = Number.isFinite(projectId) && projectId > 0;
  // A thread is an explicit act: the learner opened the chat on one activity.
  // A project conversation without one keeps the session id it always had, so
  // no existing thread on the n8n side loses its memory.
  const hasThread = Number.isFinite(threadActivityId) && threadActivityId > 0;
  const withThread = (base: string) =>
    hasThread ? `${base}:activity:${threadActivityId}` : base;
  // A project always wins: a conversation is about one subject at a time.
  const hasCourseContext =
    !hasProjectContext && Number.isFinite(courseId) && courseId > 0;
  // Set by the widget when the id came from a user-owned project scope, so a
  // colliding id in `guidedProjects` (independent serial sequence) is never
  // consulted for it. Absent (including every conversation saved before this
  // field existed) falls back to guided-first, same as today.
  const projectSource = body.projectSource === 'user' ? 'user' : undefined;
  // Tracks which table actually answered, so the n8n payload below can keep
  // sending `projectId` for guided projects only.
  let isUserProjectContext = false;

  // Both describe what the learner is enrolled in, so both are personal data
  // and always require a session.
  if ((hasProjectContext || hasCourseContext) && !userId) {
    return withAnonCookie(
      accessDenied(401, {
        title: 'Necesito saber quién eres',
        body: 'Para acompañarte con tu curso o tu proyecto tengo que ver tu progreso, y para eso necesitas una cuenta. Créala gratis y estrenas 10 días de Premium.',
        primary: { label: 'Crear cuenta gratis', href: '/sign-up' },
        secondary: { label: 'Ya tengo cuenta', href: '/sign-in' },
      })
    );
  }

  let context = '';
  let sessionId = userId ? `${userId}:artie` : `anon:${anonId}:artie`;

  if (hasProjectContext && userId) {
    // `projectSource: 'user'` short-circuits straight to the general table —
    // a request explicitly scoped to a user project never touches the
    // premium gate below, so it can never be mistaken for a guided one.
    const guidedProject =
      projectSource === 'user'
        ? null
        : await getGuidedProjectById(projectId, userId);

    if (guidedProject) {
      // Enrollment gate: the agents only ever see projects the learner owns.
      // Byte-identical to before the fallback branch below existed.
      if (!guidedProject.enrolled) {
        return accessDenied(403, {
          title: 'Este proyecto guiado es Premium',
          body: 'Los proyectos guiados vienen conmigo de mentor: te acompaño actividad por actividad hasta que lo termines. Necesitas un plan Pro o Premium activo para entrar.',
          primary: { label: 'Quiero Premium', href: '/planes' },
          secondary: {
            label: 'Ver el proyecto',
            href: `/estudiantes/proyectos-guiados/${projectId}`,
          },
        });
      }

      context = buildProjectContext(
        guidedProject,
        Number.isFinite(activityId) && activityId > 0 ? activityId : null
      );
      sessionId = withThread(`${userId}:project:${projectId}`);
    } else {
      // The id is absent from `guidedProjects` (or the scope already said
      // "user project"): fall back to the general table. `type` on that row
      // is descriptive only — ownership is the actual gate, same as every
      // other personal scope on this route.
      const userProject = await db.query.projects.findFirst({
        where: eq(projects.id, projectId),
        columns: {
          userId: true,
          name: true,
          description: true,
          planteamiento: true,
          justificacion: true,
          objetivo_general: true,
        },
      });

      if (!userProject || userProject.userId !== userId) {
        return accessDenied(403, {
          title: 'Este proyecto no es tuyo',
          body: 'Solo quien creó este proyecto puede hablar con el Coach sobre él.',
          primary: { label: 'Ver mis proyectos', href: '/proyectos' },
          secondary: null,
        });
      }

      isUserProjectContext = true;
      context = await buildUserProjectContext(
        projectId,
        userProject,
        Number.isFinite(activityId) && activityId > 0 ? activityId : null,
        isProjectMode(body.projectMode) ? body.projectMode : null
      );
      sessionId = withThread(`${userId}:userproject:${projectId}`);
    }
  } else if (hasCourseContext && userId) {
    // Same rule as projects: the agents only ever discuss courses the learner
    // actually has.
    if (!(await isUserEnrolled(courseId, userId))) {
      return accessDenied(403, {
        title: 'Todavía no estás en este curso',
        body: 'Puedo resolverte lo que quieras del contenido de este curso, pero primero tienes que estar inscrito. Con Premium entras a todos sin pagarlos uno por uno.',
        primary: { label: 'Quiero Premium', href: '/planes' },
        secondary: {
          label: 'Ver el curso',
          href: `/estudiantes/cursos/${courseId}`,
        },
      });
    }

    context = await buildCourseContext(courseId);
    // Its own thread, so course questions never bleed into the general chat.
    sessionId = `${userId}:course:${courseId}`;
  }

  // Plan metadata is not in the session token yet, so it is read from Clerk.
  // The same read gives Artie the person's first name below.
  const clerkUser = userId ? await currentUser() : null;
  const tier = userId
    ? resolveAgentQuotaTier(clerkUser?.publicMetadata, clerkUser?.createdAt)
    : 'anon';

  const quota = await consumeAgentQuota(tier, userId ?? anonId!);

  if (!quota.allowed) {
    return withAnonCookie(
      NextResponse.json(
        {
          error: 'Alcanzaste el límite de mensajes con el asistente',
          quota: toQuotaPayload(quota),
        },
        { status: 429 }
      )
    );
  }

  try {
    // What the orchestrator's system prompt needs to route the turn: who is
    // writing, from where, how the project should be built, and which
    // projects already exist. Built here, never trusted from the client.
    const artie = {
      nombre: clerkUser?.firstName?.trim() || 'sin nombre',
      origen:
        body.origin === 'entrada_principal' ? 'entrada_principal' : 'burbuja',
      modo:
        body.mode === 'guided' || body.mode === 'copilot'
          ? ARTIE_MODE_LABELS[body.mode]
          : 'sin definir',
      pagina: sanitizeArtiePage(body.page),
      // A failed read only costs Artie the list, never the whole turn.
      proyectos: userId
        ? await listArtieProjects(userId).catch((error: unknown) => {
            console.error('Error listing projects for Artie:', error);
            return 'ninguno';
          })
        : 'ninguno',
      fecha: formatArtieDate(new Date()),
    };

    const callWorkflow = (turnMessage: string) =>
      fetch(WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          [AUTH_HEADER]: AUTH_VALUE,
        },
        // No agent is requested: the orchestrator picks the specialist from what
        // the learner is asking for, and reports back which one answered.
        // `courseId`/`projectId` are the retrieval scope: they tell the workflow
        // which documents its RAG step may read. Both null is a general question.
        body: JSON.stringify({
          message: turnMessage,
          sessionId,
          context,
          agent: requestedAgent,
          courseId: hasCourseContext ? courseId : null,
          // `projectId` is the guided retrieval scope and only ever carries a
          // `guided_projects` id: the two tables have independent serial
          // sequences, so sending a user project under this key would point the
          // RAG step at a guided project that merely shares the number.
          projectId:
            hasProjectContext && !isUserProjectContext ? projectId : null,
          // The user project travels on its own key instead. Nothing indexes
          // user projects yet — `document_embeddings` can only be owned by a
          // course or a guided project — so the workflow has no documents to
          // match on it today; the whole project already reaches the agent
          // through `context`.
          userProjectId: isUserProjectContext ? projectId : null,
          clientVersion: AGENTS_CLIENT_VERSION,
          artie,
        }),
        signal: AbortSignal.timeout(60_000),
      });

    const response = await callWorkflow(message);

    if (!response.ok) {
      console.error(
        `n8n agents webhook responded ${response.status}: ${await response.text()}`
      );
      // The attempt never reached the agent, so it should not be charged.
      await refundAgentQuota(quota.key);
      return NextResponse.json(
        { error: 'El asistente no está disponible en este momento' },
        { status: 502 }
      );
    }

    let data = (await response.json()) as WorkflowReply;
    let reply = typeof data.reply === 'string' ? data.reply : '';

    if (!reply) {
      await refundAgentQuota(quota.key);
      return NextResponse.json(
        { error: 'El asistente respondió vacío' },
        { status: 502 }
      );
    }

    // Cards the widget renders under the reply. A malformed entry is dropped
    // on its own: the reply itself always goes through.
    let actions = parseArtieActions(data.actions);
    const today = formatInTimeZone(new Date(), 'America/Bogota', 'yyyy-MM-dd');

    // A plan that breaks the structure rules goes back to Artie, so the card
    // only ever shows a plan that can be saved. A failed retry keeps the
    // reply already in hand.
    for (let attempt = 0; attempt < MAX_PLAN_RETRIES; attempt++) {
      const issues = draftedPlanIssues(actions, today);
      if (issues.length === 0) break;
      const retry = await callWorkflow(replanMessage(issues)).catch(
        (error: unknown) => {
          console.error('Artie replan request failed:', error);
          return null;
        }
      );
      if (!retry?.ok) break;
      const retried = (await retry
        .json()
        .catch(() => null)) as WorkflowReply | null;
      if (typeof retried?.reply !== 'string' || !retried.reply) break;
      data = retried;
      reply = retried.reply;
      actions = parseArtieActions(retried.actions);
    }

    // The card shows the dates the project will be saved with.
    actions = actions.map((action) =>
      action.type === 'crear_proyecto'
        ? { ...action, proyecto: scheduleArtieDraft(action.proyecto, today) }
        : action
    );

    // Falls back to the orchestrator itself when the workflow answered without
    // delegating, so the client always gets a valid agent to display.
    const agent: AgentId = isAgentId(data.agent) ? data.agent : 'artie';

    // Without an account nothing is saved yet: the card asks to sign up, so
    // the text must not claim the project was created.
    const finalReply =
      !userId && actions.some((action) => action.type === 'crear_proyecto')
        ? SIGNED_OUT_CREATE_REPLY
        : reply;

    return withAnonCookie(
      NextResponse.json({
        reply: finalReply,
        agent,
        actions,
        sessionId,
        quota: toQuotaPayload(quota),
      })
    );
  } catch (error) {
    console.error('Error calling n8n agents webhook:', error);
    await refundAgentQuota(quota.key);
    return NextResponse.json(
      { error: 'No pudimos contactar al asistente' },
      { status: 502 }
    );
  }
}
