import { z } from 'zod';

/**
 * Structured steps Artie can attach to a reply, next to its text. The n8n
 * workflow fills them from its tool calls, so they are written by an LLM:
 * every field is parsed leniently (numbers as strings, missing lists, loose
 * enum spellings) and a malformed entry is dropped instead of failing the
 * whole reply.
 *
 * The chat route validates with `parseArtieActions`; the widget only imports
 * the types from here, so zod never ships in the client bundle.
 */

/** Where the message was written: the big idea box or the chat bubble. */
export type ArtieOrigin = 'entrada_principal' | 'burbuja';

/** How much Artie does on the project being built in this conversation. */
export type ArtieChatMode = 'guided' | 'copilot';

export type ArtieItemStatus = 'pendiente' | 'listo';
export type ArtieTrafficLight = 'verde' | 'amarillo' | 'rojo';
export type ArtieProjectMode = 'Guiado' | 'Copiloto';

export interface ArtieProjectActivity {
  titulo: string;
  estado: ArtieItemStatus;
  descripcion: string;
  /** What has to be handed in for the activity to count as completed. */
  resultado_esperado: string;
  /** Estimated hours of work; weights the activity in the schedule. */
  horas?: number;
  /** YYYY-MM-DD, stamped by the server from the schedule, never by Artie. */
  fecha_inicio?: string;
  fecha_fin?: string;
}

export interface ArtieProjectObjective {
  titulo: string;
  /** Met when every activity of the objective is completed. */
  logro_esperado: string;
  estado: ArtieItemStatus;
  nota?: string;
  es_cobro?: boolean;
  /** YYYY-MM-DD, stamped by the server from the schedule, never by Artie. */
  fecha_inicio?: string;
  fecha_fin?: string;
  actividades: ArtieProjectActivity[];
}

export interface ArtieProjectDraft {
  titulo: string;
  problema: string;
  cliente: string;
  descripcion?: string;
  supuestos: string[];
  tipo_proyecto?: string;
  punto_partida?: string;
  tipo_cliente?: string;
  modo?: ArtieProjectMode;
  horas_semana?: number;
  /** YYYY-MM-DD. */
  fecha_inicio?: string;
  /** YYYY-MM-DD; also read from the older `fecha_meta`. */
  fecha_fin?: string;
  objetivos: ArtieProjectObjective[];
}

export interface ArtieEvaluationCriterion {
  nombre: string;
  semaforo: ArtieTrafficLight;
  razon: string;
}

export type ArtieAction =
  | { type: 'abrir_formulario_proyecto'; incluir_modo: boolean }
  | {
      type: 'proponer_problema';
      problema: string;
      cliente: string;
      alternativa_actual: string;
      supuestos: string[];
    }
  | {
      type: 'mostrar_evaluacion';
      criterios: ArtieEvaluationCriterion[];
      por_validar: string;
      accion_48h: string;
      version_enfocada?: string;
    }
  | { type: 'crear_proyecto'; proyecto: ArtieProjectDraft };

/** Objectives and activities a project created by Artie may carry. */
export const ARTIE_MAX_OBJECTIVES = 4;
export const ARTIE_MAX_ACTIVITIES_PER_OBJECTIVE = 6;

/** More than this in one reply is a model loop, not a plan. */
const MAX_ACTIONS_PER_REPLY = 6;

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The base of every lenient field. zod 4 rejects a missing key even for
 * `z.unknown()`, so each field starts optional and its transform supplies
 * the default.
 */
const loose = z.unknown().optional();

const lower = (value: unknown) =>
  typeof value === 'string' ? value.trim().toLowerCase() : '';

/** A string field; numbers are accepted and anything else becomes ''. */
const text = loose.transform((value) =>
  typeof value === 'string'
    ? value.trim()
    : typeof value === 'number' && Number.isFinite(value)
      ? String(value)
      : ''
);

const optionalText = text.transform((value) => value || undefined);

const flag = loose.transform((value) =>
  typeof value === 'boolean'
    ? value
    : lower(value) === 'true' || value === 1 || lower(value) === 'si'
);

const optionalNumber = loose.transform((value) => {
  const parsed =
    typeof value === 'number'
      ? value
      : typeof value === 'string' && value.trim()
        ? Number(value.replace(',', '.'))
        : Number.NaN;
  return Number.isFinite(parsed) && parsed > 0 ? parsed : undefined;
});

const DONE_WORDS = new Set([
  'listo',
  'lista',
  'done',
  'completed',
  'complete',
  'completado',
  'completada',
  'hecho',
  'hecha',
]);

/** Anything that is not clearly done is still pending. */
const status = loose.transform((value): ArtieItemStatus =>
  DONE_WORDS.has(lower(value)) ? 'listo' : 'pendiente'
);

const TRAFFIC_LIGHTS: Record<string, ArtieTrafficLight> = {
  verde: 'verde',
  green: 'verde',
  amarillo: 'amarillo',
  yellow: 'amarillo',
  rojo: 'rojo',
  red: 'rojo',
};

const trafficLight = loose.transform(
  (value): ArtieTrafficLight => TRAFFIC_LIGHTS[lower(value)] ?? 'amarillo'
);

const projectMode = loose.transform((value): ArtieProjectMode | undefined => {
  const normalized = lower(value);
  if (normalized.startsWith('guia') || normalized === 'guided') {
    return 'Guiado';
  }
  if (normalized.startsWith('copilot')) return 'Copiloto';
  return undefined;
});

const goalDate = loose.transform((value) =>
  typeof value === 'string' && DATE_PATTERN.test(value.trim())
    ? value.trim()
    : undefined
);

/** Keeps the entries that parse and drops the rest, one by one. */
function lenientList<T>(item: z.ZodType<T>) {
  return loose.transform((value): T[] => {
    const list = Array.isArray(value)
      ? (value as unknown[])
      : value === undefined || value === null || value === ''
        ? []
        : [value];

    return list.flatMap((entry) => {
      const parsed = item.safeParse(entry);
      return parsed.success ? [parsed.data] : [];
    });
  });
}

const nonEmptyText = text.refine((value) => value.length > 0);

/**
 * Copies an older key onto its current name when the current one is absent,
 * so replies from the previous tool schema keep parsing.
 */
const renamed = (from: string, to: string) =>
  loose.transform((value) => {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return value;
    }
    const record = value as Record<string, unknown>;
    return record[to] === undefined ? { ...record, [to]: record[from] } : value;
  });

const activity = loose
  .transform((value) => (typeof value === 'string' ? { titulo: value } : value))
  .pipe(
    z.object({
      titulo: nonEmptyText,
      estado: status,
      descripcion: text,
      resultado_esperado: text,
      horas: optionalNumber,
      fecha_inicio: goalDate,
      fecha_fin: goalDate,
    })
  );

const objective = renamed('listo_cuando', 'logro_esperado').pipe(
  z.object({
    titulo: nonEmptyText,
    logro_esperado: text,
    estado: status,
    nota: optionalText,
    es_cobro: flag,
    fecha_inicio: goalDate,
    fecha_fin: goalDate,
    actividades: lenientList(activity).transform((list) =>
      list.slice(0, ARTIE_MAX_ACTIVITIES_PER_OBJECTIVE)
    ),
  })
);

const project = renamed('fecha_meta', 'fecha_fin').pipe(
  z.object({
    titulo: nonEmptyText,
    problema: text,
    cliente: text,
    descripcion: optionalText,
    supuestos: lenientList(nonEmptyText),
    tipo_proyecto: optionalText,
    punto_partida: optionalText,
    tipo_cliente: optionalText,
    modo: projectMode,
    horas_semana: optionalNumber,
    fecha_inicio: goalDate,
    fecha_fin: goalDate,
    objetivos: lenientList(objective).transform((list) =>
      list.slice(0, ARTIE_MAX_OBJECTIVES)
    ),
  })
);

const criterion = z.object({
  nombre: nonEmptyText,
  semaforo: trafficLight,
  razon: text,
});

const actionSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('abrir_formulario_proyecto'),
    incluir_modo: flag,
  }),
  z.object({
    type: z.literal('proponer_problema'),
    problema: nonEmptyText,
    cliente: text,
    alternativa_actual: text,
    supuestos: lenientList(nonEmptyText),
  }),
  z.object({
    type: z.literal('mostrar_evaluacion'),
    criterios: lenientList(criterion),
    por_validar: text,
    accion_48h: text,
    version_enfocada: optionalText,
  }),
  z.object({
    type: z.literal('crear_proyecto'),
    proyecto: project,
  }),
]);

/**
 * Parses a project draft posted back by the browser. The server re-parses
 * it instead of trusting the card's copy. Returns null when it is unusable.
 */
export function parseArtieProjectDraft(raw: unknown): ArtieProjectDraft | null {
  const parsed = project.safeParse(raw);
  return parsed.success ? (parsed.data as ArtieProjectDraft) : null;
}

/**
 * Validates the `actions` list of an n8n reply. Never throws: an unknown or
 * broken entry is skipped, so a bad tool call can only lose its own card,
 * never the text of the reply.
 */
export function parseArtieActions(raw: unknown): ArtieAction[] {
  if (!Array.isArray(raw)) return [];

  const actions: ArtieAction[] = [];
  for (const entry of raw as unknown[]) {
    if (actions.length >= MAX_ACTIONS_PER_REPLY) break;
    const parsed = actionSchema.safeParse(entry);
    if (parsed.success) actions.push(parsed.data as ArtieAction);
  }
  return actions;
}
