import { relations, sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  date,
  decimal,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  real,
  serial,
  smallint,
  text,
  timestamp,
  unique,
  uniqueIndex,
  varchar,
  vector,
} from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { GuidedActivitySubmissionFile } from '~/lib/guidedActivitySubmissions';

/** Stored state of a plan objective or activity ("atrasado" is computed). */
export const PLAN_ITEM_STATUSES = [
  'pendiente',
  'en_progreso',
  'completado',
] as const;

/** How a deliverable of a project activity was handed in. */
export const DELIVERY_SOURCES = [
  'texto',
  'archivo',
  'enlace',
  'coach',
] as const;

/** Coach review of a deliverable against the activity's expected result. */
export const DELIVERY_REVIEW_STATUSES = [
  'pendiente',
  'aprobada',
  'rechazada',
] as const;

/** Messages the Coach leaves in an activity chat outside a live reply. */
export const ACTIVITY_MESSAGE_KINDS = [
  'revision',
  'checkin',
  'recordatorio',
  'coach',
] as const;

export const users = pgTable(
  'users',
  {
    id: text('id').primaryKey(),
    role: text('role', {
      enum: ['estudiante', 'educador', 'admin', 'super-admin'],
    }).notNull(),
    name: text('name'),
    email: text('email').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    phone: text('phone'),
    country: text('country'),
    city: text('city'),
    address: text('address'),
    age: integer('age'),
    birthDate: date('birth_date'),
    subscriptionStatus: text('subscription_status')
      .default('inactive')
      .notNull(),
    subscriptionEndDate: timestamp('subscription_end_date', {
      withTimezone: true,
      mode: 'date',
    }),
    planType: text('plan_type', {
      enum: ['none', 'Pro', 'Premium', 'Enterprise'],
    }),
    enrollmentStatus: text('enrollment_status').default('Nuevo'),
    purchaseDate: timestamp('purchase_date', {
      withTimezone: true,
      mode: 'date',
    }),

    // ➕ Campos que ya estabas usando en la ruta
    document: text('document'),
    modalidad: text('modalidad'), // ⚠️ dejar SOLO ESTA definición (no duplicar)
    inscripcionValor: integer('inscripcion_valor'),
    paymentMethod: text('payment_method'),
    cuota1Fecha: date('cuota1_fecha'),
    cuota1Metodo: text('cuota1_metodo'),
    cuota1Valor: integer('cuota1_valor'),
    valorPrograma: integer('valor_programa'),
    inscripcionOrigen: text('inscripcion_origen'),

    // ➕ Campos migrados desde user_inscription_details (mismos nombres snake_case)
    identificacionTipo: text('identificacion_tipo'),
    identificacionNumero: text('identificacion_numero'),
    nivelEducacion: text('nivel_educacion'),
    tieneAcudiente: text('tiene_acudiente'),
    acudienteNombre: text('acudiente_nombre'),
    acudienteContacto: text('acudiente_contacto'),
    acudienteEmail: text('acudiente_email'),

    programa: text('programa'),
    fechaInicio: text('fecha_inicio'), // si luego quieres date: cambia a date('fecha_inicio')
    comercial: text('comercial'),
    sede: text('sede'),
    horario: text('horario'),
    // Grupo del estudiante: campo libre (no ligado a la tabla `grupos`).
    // La columna ya existía en la BD como `grupo`.
    grupos: text('grupo'),
    numeroCuotas: text('numero_cuotas'),
    pagoInscripcion: text('pago_inscripcion'),
    pagoCuota1: text('pago_cuota1'),

    // Claves S3 (documentos subidos)
    idDocKey: text('id_doc_key'),
    utilityBillKey: text('utility_bill_key'),
    diplomaKey: text('diploma_key'),
    pagareKey: text('pagare_key'),

    // Campos para educadores
    profesion: text('profesion'),
    descripcion: text('descripcion'),
    profileImageKey: text('profile_image_key'),

    // Campos de perfil público (editables por el usuario desde el frontend)
    username: text('username'),
    bio: text('bio'),
    website: text('website'),
    location: text('location'),
    coverImageKey: text('cover_image_key'),
  },
  (table) => [
    unique('users_email_role_unique').on(table.email, table.role),
    unique('users_username_unique').on(table.username),
  ]
);

// Tabla de categorías
export const categories = pgTable('categories', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  is_featured: boolean('is_featured').default(false),
});

// tabla para likes en posts
export const postLikes = pgTable(
  'post_likes',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => posts.id)
      .notNull(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [unique('uniq_post_like').on(table.postId, table.userId)]
);

export const projectLikes = pgTable(
  'project_likes',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_project_like').on(table.projectId, table.userId),
    index('project_likes_project_idx').on(table.projectId),
    index('project_likes_user_idx').on(table.userId),
  ]
);

export const projectSaves = pgTable(
  'project_saves',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_project_save').on(table.projectId, table.userId),
    index('project_saves_project_idx').on(table.projectId),
    index('project_saves_user_idx').on(table.userId),
  ]
);

export const projectFollows = pgTable(
  'project_follows',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_project_follow').on(table.projectId, table.userId),
    index('project_follows_project_idx').on(table.projectId),
    index('project_follows_user_idx').on(table.userId),
  ]
);

export const projectShares = pgTable(
  'project_shares',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_project_share').on(table.projectId, table.userId),
    index('project_shares_project_idx').on(table.projectId),
    index('project_shares_user_idx').on(table.userId),
  ]
);

export const projectComments = pgTable(
  'project_comments',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('project_comments_project_idx').on(table.projectId),
    index('project_comments_user_idx').on(table.userId),
  ]
);

// Tabla de hilos de retroalimentación (feedback) sobre un proyecto.
// Distinta de `projectComments` (comentarios planos del feed social):
// esta tabla soporta hilos de 2 niveles (raíz + respuestas, estilo
// YouTube/Facebook) con permisos de lectura/escritura propios.
export const projectFeedback = pgTable(
  'project_feedback',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    // null = hilo raíz; con valor = respuesta. Las respuestas siempre
    // apuntan a una entrada RAÍZ (profundidad máxima 2): una respuesta a
    // una respuesta se re-asocia a la raíz de esa respuesta en la API, en
    // vez de anidarse más profundo.
    parentId: integer('parent_id').references(
      (): AnyPgColumn => projectFeedback.id,
      { onDelete: 'cascade' }
    ),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    // Snapshot del rol del autor (users.role) en el momento de escribir el
    // mensaje, NO un valor derivado en vivo: así la UI puede mostrar la
    // insignia "Educador"/"Admin" correcta incluso si el rol de esa persona
    // cambia más adelante; un cambio de rol nunca debe reescribir el
    // historial de retroalimentación.
    authorRole: text('author_role', {
      enum: ['estudiante', 'educador', 'admin', 'super-admin'],
    }).notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    index('project_feedback_project_idx').on(table.projectId),
    index('project_feedback_parent_idx').on(table.parentId),
  ]
);

// Tabla de nivel
export const nivel = pgTable('nivel', {
  id: serial('id').primaryKey(),
  name: text('name').notNull(),
  description: text('description').notNull(),
});

// Tabla de cursos
export const courses = pgTable('courses', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  subtitle: varchar('subtitle', { length: 255 }),
  description: text('description'),
  coverImageKey: text('cover_image_key').default(sql`NULL`), // Changed from .default(null)
  coverVideoCourseKey: text('cover_video_course_key').default(sql`NULL`),
  categoryid: integer('categoryid')
    .references(() => categories.id)
    .notNull(),
  instructor: text('instructor').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  creatorId: text('creator_id')
    .references(() => users.id)
    .notNull(),
  rating: real('rating').default(0),
  modalidadesid: integer('modalidadesid')
    .references(() => modalidades.id)
    .notNull(),
  nivelid: integer('nivelid')
    .references(() => nivel.id)
    .notNull(),
  courseTypeId: integer('course_type_id')
    .references(() => courseTypes.id)
    .default(sql`NULL`),
  individualPrice: integer('individual_price'),
  requiresProgram: boolean('requires_program').default(false),
  isActive: boolean('is_active').default(true),
  is_top: boolean('is_top').default(false),
  is_featured: boolean('is_featured').default(false),
  // 👉 Agrega la columna embedding para pgvector (usa 1536 dimensiones para OpenAI)
  embedding: vector('embedding', { dimensions: 1536 }),
  metaPixelId: text('meta_pixel_id'), // Pixel Meta/Facebook dinámico por curso
  horario: text('horario'),
  espacios: text('espacios'),
  scheduleOptionId: integer('schedule_option_id')
    .references(() => scheduleOptions.id)
    .default(sql`NULL`),
  spaceOptionId: integer('space_option_id')
    .references(() => spaceOptions.id)
    .default(sql`NULL`),
  certificationTypeId: integer('certification_type_id')
    .references(() => certificationTypes.id)
    .default(sql`NULL`),
  visibility: boolean('visibility').default(true),
  idTypesCourses: integer('id_types_courses').references(() => typesCourses.id),
});

// Tabla de tipos de certificación
export const certificationTypes = pgTable('certification_types', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tabla de tipos de actividades
export const typeActi = pgTable('type_acti', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
});

// Tabla de actividades
export const activities = pgTable('activities', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  typeid: integer('type_id')
    .references(() => typeActi.id)
    .notNull(),
  lessonsId: integer('lessons_id')
    .references(() => lessons.id)
    .notNull(),
  lastUpdated: timestamp('last_updated').defaultNow().notNull(),
  revisada: boolean('revisada').default(false),
  parametroId: integer('parametro_id').references(() => parametros.id),
  porcentaje: real('porcentaje'),
  fechaMaximaEntrega: timestamp('fecha_maxima_entrega'),
  fechaInicioActividad: timestamp('fecha_inicio_actividad'),
});

// Tabla de inscripciones
export const enrollments = pgTable('enrollments', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .default(sql`NULL`),
  enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  completed: boolean('completed').default(false),
  isPermanent: boolean('is_permanent').default(false).notNull(),
});

// Registro de matrículas y desmatrículas en cursos: quién, cuándo y desde
// dónde. Sin llaves foráneas a propósito: el registro sobrevive aunque se
// borre el usuario o el curso. (scripts/enrollment_logs.sql)
export const enrollmentLogs = pgTable(
  'enrollment_logs',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id').notNull(),
    courseId: integer('course_id').notNull(),
    accion: text('accion', { enum: ['matricula', 'desmatricula'] }).notNull(),
    // Pantalla o flujo que lo hizo (p. ej. "curso: quitar estudiante").
    origen: text('origen').notNull(),
    // Cuenta que hizo el cambio (null: sistema / sin sesión).
    actorId: text('actor_id'),
    detalle: text('detalle'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('enrollment_logs_user_idx').on(t.userId),
    index('enrollment_logs_course_idx').on(t.courseId),
  ]
);

// Tabla de preferencias
export const preferences = pgTable('preferences', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  area_cono: text('area_cono'),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  categoryid: integer('categoryid')
    .references(() => categories.id)
    .notNull(),
});

// Tabla de lecciones
export const lessons = pgTable('lessons', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'), // Descripción de la lección
  duration: integer('duration').notNull(),
  // NUEVO: índice de orden explícito para evitar depender del título
  orderIndex: integer('order_index').notNull().default(0),
  coverImageKey: text('cover_image_key').notNull(), // Clave de la imagen en S3
  coverVideoKey: text('cover_video_key').notNull(), // Clave del video en S3
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(), // Relación con la tabla cursos
  createdAt: timestamp('created_at').defaultNow().notNull(), // Fecha de creación
  updatedAt: timestamp('updated_at').defaultNow().notNull(), // Fecha de última actualización
  lastUpdated: timestamp('last_updated').defaultNow().notNull(), // Fecha de última actualización
  resourceKey: text('resource_key').notNull(), // Clave del recurso en S3
  resourceNames: text('resource_names').notNull(), // Nombre del recurso
});

export const modalidades = pgTable('modalidades', {
  id: serial('id').primaryKey(), // ID autoincremental de la modalidad
  name: varchar('name', { length: 255 }).notNull(), // Nombre de la modalidad
  description: text('description'), // Descripción de la modalidad
});

// Tabla de puntajes
export const scores = pgTable('scores', {
  id: serial('id').primaryKey(),
  score: real('score').notNull(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  categoryid: integer('categoryid')
    .references(() => categories.id)
    .notNull(),
});

// Tabla de cursos tomados
export const coursesTaken = pgTable('courses_taken', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
});

// Tabla de relación muchos-a-muchos entre cursos e instructores
export const courseInstructors = pgTable(
  'course_instructors',
  {
    id: serial('id').primaryKey(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    instructorId: text('instructor_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('course_instructor_unique').on(table.courseId, table.instructorId),
  ]
);

// Tabla de proyectos
export const projects = pgTable('projects', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'), // Descripción general generada por IA
  planteamiento: text('planteamiento').notNull(), // Problema a resolver
  justificacion: text('justificacion').notNull(),
  objetivo_general: text('objetivo_general').notNull(),
  requirements: text('requirements'), // Requisitos del proyecto (JSON array)
  coverImageKey: text('cover_image_key'),
  coverVideoKey: text('cover_video_key'),
  type_project: varchar('type_project', { length: 255 }).notNull(), // Mantener por compatibilidad
  projectTypeId: integer('project_type_id')
    .references(() => projectTypes.id)
    .default(sql`NULL`),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .default(sql`NULL`), // Opcional: proyecto asociado a un curso
  // Descriptivo, no autoritativo: la comprobación de acceso al chat del coach
  // sigue basándose en la propiedad (userId), no en este valor.
  type: text('type', { enum: ['course', 'user'] })
    .default('course')
    .notNull(),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  isPublic: boolean('is_public').default(false).notNull(),
  needsCollaborators: boolean('needs_collaborators').default(false).notNull(),
  publicComment: text('public_comment'), // <-- Nuevo campo para comentario público
  // Cambia estos campos a snake_case para que Drizzle los mapee correctamente
  fecha_inicio: date('fecha_inicio'),
  fecha_fin: date('fecha_fin'),
  duration_unit: varchar('duration_unit', { length: 50 }), // 'dias', 'semanas', 'meses'
  tipo_visualizacion: text('tipo_visualizacion', {
    enum: ['meses', 'dias'],
  }).default('meses'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  horas_por_dia: integer('horas_por_dia'), // NUEVO: Horas por día de trabajo
  total_horas: integer('total_horas'), // NUEVO: Total de horas del proyecto
  tiempo_estimado: integer('tiempo_estimado'), // NUEVO: Tiempo estimado (en días o similar)
  dias_estimados: integer('dias_estimados'), // NUEVO: Días estimados por cálculo automático
  dias_necesarios: integer('dias_necesarios'), // NUEVO: Días necesarios por edición manual
  multimedia: text('multimedia'), // NUEVO: JSON array de multimedia (imágenes y videos adicionales)
  // GitHub repository linked by the owner; shown in the project's
  // Repositorio tab through /api/github/repo.
  repositoryUrl: text('repository_url'),
  // Project definition Artie saves when it creates the project.
  client: text('client'),
  clientType: text('client_type'),
  assumptions: text('assumptions'), // JSON array of strings
  projectKind: text('project_kind'),
  startingPoint: text('starting_point'),
  workMode: text('work_mode', { enum: ['guided', 'copilot'] }),
  hoursPerWeek: integer('hours_per_week'),
  // Running summary of the Coach conversation, kept apart from the RAG.
  coachSummary: text('coach_summary'),
  coachSummaryUpdatedAt: timestamp('coach_summary_updated_at'),
});

// Tabla de publicaciones de la comunidad (feed /proyectos)
export const communityPosts = pgTable('community_posts', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  // Nullable: null significa una publicación general, no asociada a ningún
  // proyecto. onDelete 'set null' (en vez de 'cascade') evita que borrar un
  // proyecto rompa o elimine el feed: la publicación permanece como
  // publicación general en lugar de convertirse en huérfana o desaparecer.
  projectId: integer('project_id').references(() => projects.id, {
    onDelete: 'set null',
  }),
  kind: text('kind', {
    enum: ['none', 'update', 'milestone', 'request'],
  })
    .default('none')
    .notNull(),
  content: text('content').notNull(),
  imageKey: text('image_key'),
  linkUrl: text('link_url'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdateFn(() => new Date()),
});

// Tabla de comentarios de una publicación de la comunidad.
// Anidamiento ILIMITADO: `parentId` apunta a otro comentario de esta misma
// tabla (null = comentario de primer nivel, colgado directo de la
// publicación), al estilo de Facebook. Se distingue de `projectFeedback`,
// que cuelga de un proyecto y limita la profundidad a 2 re-asociando cada
// respuesta a su raíz.
export const communityPostComments = pgTable(
  'community_post_comments',
  {
    id: serial('id').primaryKey(),
    postId: integer('post_id')
      .references(() => communityPosts.id, { onDelete: 'cascade' })
      .notNull(),
    // null = comentario raíz. El `onDelete: 'cascade'` de la BD es solo la
    // red de seguridad para cuando se borra la publicación entera: el
    // borrado normal de un comentario desde la API NO elimina la fila
    // cuando tiene respuestas, la marca con `deletedAt` para no llevarse por
    // delante lo que escribieron otras personas.
    parentId: integer('parent_id').references(
      (): AnyPgColumn => communityPostComments.id,
      { onDelete: 'cascade' }
    ),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    content: text('content').notNull(),
    // Lápida: con valor, el comentario se muestra como "Comentario
    // eliminado" y conserva visibles sus respuestas.
    deletedAt: timestamp('deleted_at'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at')
      .defaultNow()
      .notNull()
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    index('community_post_comments_post_idx').on(table.postId),
    index('community_post_comments_parent_idx').on(table.parentId),
  ]
);

// Tabla de objetivos especificos proyectos
export const specificObjectives = pgTable('specific_objectives', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  description: text('description').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  // Structured plan (projects created by Artie). Older rows keep only
  // `description`; readers fall back to it.
  title: text('title'),
  expectedAchievement: text('expected_achievement'),
  startDate: date('start_date'),
  endDate: date('end_date'),
  status: text('status', { enum: PLAN_ITEM_STATUSES }),
  position: integer('position'),
  isFirstCharge: boolean('is_first_charge').default(false).notNull(),
});

export const specificObjectivesRelations = relations(
  specificObjectives,
  ({ one }) => ({
    project: one(projects, {
      fields: [specificObjectives.projectId],
      references: [projects.id],
    }),
  })
);
// Tabla de actividades proyectos
export const projectActivities = pgTable('project_activities', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  objectiveId: integer('objective_id') // <-- NUEVO: relación con specific_objectives
    .references(() => specificObjectives.id, { onDelete: 'cascade' }),
  description: text('description').notNull(),
  linkUrl: text('link_url'),
  startDate: date('start_date'),
  endDate: date('end_date'),
  deliverableKey: text('deliverable_key'),
  deliverableUrl: text('deliverable_url'),
  deliverableName: text('deliverable_name'),
  deliverableDescription: text('deliverable_description'),
  deliverableSubmittedAt: timestamp('deliverable_submitted_at'),
  // IMPORTANTE: El nombre en la BD es 'responsible_user_id', en el frontend mapea como 'responsibleUserId'
  responsibleUserId: text('responsible_user_id').references(() => users.id), // Usuario responsable (puede ser null)
  hoursPerDay: integer('hours_per_day'), // Horas al día dedicadas a la actividad
  // Structured plan (projects created by Artie). "Atrasado" is never stored:
  // it is computed from `endDate` when the activity is not completed.
  title: text('title'),
  expectedResult: text('expected_result'),
  status: text('status', { enum: PLAN_ITEM_STATUSES }),
  position: integer('position'),
  completedAt: timestamp('completed_at'),
});

//Tabla de cronograma
export const projectSchedule = pgTable('project_schedule', {
  id: serial('id').primaryKey(),
  activityId: integer('activity_id')
    .references(() => projectActivities.id, { onDelete: 'cascade' })
    .notNull(),
  month: integer('month').notNull(), // 0 = enero, 11 = diciembre
});
//Relacion actividades Proyecto
export const projectActivitiesRelations = relations(
  projectActivities,
  ({ one, many }) => ({
    project: one(projects, {
      fields: [projectActivities.projectId],
      references: [projects.id],
    }),
    objective: one(specificObjectives, {
      // <-- NUEVO: relación con objetivos específicos
      fields: [projectActivities.objectiveId],
      references: [specificObjectives.id],
    }),
    schedule: many(projectSchedule),
  })
);
//Relacion cronograma Actividades
export const projectScheduleRelations = relations(
  projectSchedule,
  ({ one }) => ({
    activity: one(projectActivities, {
      fields: [projectSchedule.activityId],
      references: [projectActivities.id],
    }),
  })
);

// Tabla de proyectos tomados
export const projectsTaken = pgTable('projects_taken', {
  id: serial('id').primaryKey(), // ID autoincremental
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  isInvited: boolean('is_invited').default(false).notNull(), // Indica si fue invitado (solo puede subir entregables)
});

// Tabla de progreso de lecciones por usuario
export const userLessonsProgress = pgTable(
  'user_lessons_progress',
  {
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    lessonId: integer('lesson_id')
      .references(() => lessons.id)
      .notNull(),
    progress: real('progress').default(0).notNull(),
    lastPositionSeconds: real('last_position_seconds').default(0).notNull(),
    isCompleted: boolean('is_completed').default(false).notNull(),
    isLocked: boolean('is_locked').default(true),
    isNew: boolean('is_new').default(true).notNull(),
    lastUpdated: timestamp('last_updated').defaultNow().notNull(),
  },
  // AÑADIR índice único para soportar onConflictDoUpdate y evitar duplicados
  (table) => [
    unique('uniq_user_lesson_progress').on(table.userId, table.lessonId),
  ]
);

//tabla de foros
// Tabla de foros
export const forums = pgTable(
  'forums',
  {
    id: serial('id').primaryKey(),

    // Foro asociado a un curso.
    // Es nullable porque también puede pertenecer a un proyecto guiado.
    courseId: integer('course_id').references(() => courses.id, {
      onDelete: 'cascade',
    }),

    // Foro asociado a un proyecto guiado.
    // Es nullable porque también puede pertenecer a un curso.
    guidedProjectId: integer('guided_project_id').references(
      () => guidedProjects.id,
      {
        onDelete: 'cascade',
      }
    ),

    title: varchar('title', { length: 255 }).notNull(),

    // Usuario que creó el foro
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),

    description: text('description'),

    // Archivos opcionales
    coverImageKey: text('cover_image_key'),
    documentKey: text('document_key'),

    createdAt: timestamp('created_at').defaultNow().notNull(),

    updatedAt: timestamp('updated_at')
      .defaultNow()
      .notNull()
      .$onUpdateFn(() => new Date()),
  },
  (table) => [
    // Índices para consultar los foros por propietario
    index('forums_course_id_idx').on(table.courseId),

    index('forums_guided_project_id_idx').on(table.guidedProjectId),

    // El foro debe pertenecer exactamente a uno:
    // curso O proyecto guiado
    check(
      'forums_exactly_one_owner_check',
      sql`
        (
          ${table.courseId} IS NOT NULL
          AND ${table.guidedProjectId} IS NULL
        )
        OR
        (
          ${table.courseId} IS NULL
          AND ${table.guidedProjectId} IS NOT NULL
        )
      `
    ),
  ]
);

//tabla de posts
export const posts = pgTable('posts', {
  id: serial('id').primaryKey(),
  forumId: integer('forum_id')
    .references(() => forums.id)
    .notNull(), // Relación con el foro
  userId: text('user_id')
    .references(() => users.id)
    .notNull(), // El usuario que hace el post
  content: text('content').notNull(), // Contenido del post
  imageKey: text('image_key'), // NUEVO: para imagen
  audioKey: text('audio_key'), // NUEVO: para audio
  videoKey: text('video_key'), // NUEVO: para video
  createdAt: timestamp('created_at').defaultNow().notNull(), // Fecha de creación
  updatedAt: timestamp('updated_at').defaultNow().notNull(), // Fecha de última actualización
});

export const postReplies = pgTable('post_replies', {
  id: serial('id').primaryKey(),
  postId: integer('post_id')
    .references(() => posts.id)
    .notNull(), // Relaciona la respuesta con el post original
  userId: text('user_id')
    .references(() => users.id)
    .notNull(), // El usuario que hace la respuesta
  content: text('content').notNull(),
  imageKey: text('image_key'), // NUEVO: para imagen
  audioKey: text('audio_key'), // NUEVO: para audio
  videoKey: text('video_key'), // NUEVO: para video
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at')
    .defaultNow()
    .notNull()
    .$onUpdateFn(() => new Date()),
});

// Tabla de progreso de actividades por usuario
export const userActivitiesProgress = pgTable('user_activities_progress', {
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  activityId: integer('activity_id')
    .references(() => activities.id)
    .notNull(),
  progress: real('progress').default(0).notNull(),
  isCompleted: boolean('is_completed').default(false).notNull(),
  lastUpdated: timestamp('last_updated').defaultNow().notNull(),
  revisada: boolean('revisada').references(() => activities.revisada),
  attemptCount: integer('attempt_count').default(0),
  finalGrade: real('final_grade'),
  lastAttemptAt: timestamp('last_attempt_at'),
});

//Tabla de sistema de tickets
export const tickets = pgTable('tickets', {
  id: serial('id').primaryKey(),
  creatorId: text('creator_id')
    .references(() => users.id)
    .notNull(),
  comments: varchar('comments', { length: 255 }),
  description: text('description').notNull(),
  estado: text('estado', {
    enum: ['abierto', 'en proceso', 'en revision', 'solucionado', 'cerrado'],
  })
    .default('abierto')
    .notNull(),
  tipo: text('tipo', {
    enum: ['otro', 'bug', 'revision', 'logs'],
  }).notNull(),
  email: text('email').notNull(),
  coverImageKey: text('cover_image_key'),
  videoKey: text('video_key'),
  documentKey: text('document_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  title: varchar('title', { length: 50 }).notNull(),
});

//Tabla de comentarios de tickets
export const ticketComments = pgTable('ticket_comments', {
  id: serial('id').primaryKey(),
  ticketId: integer('ticket_id')
    .references(() => tickets.id)
    .notNull(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  content: text('content').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  sender: text('sender').notNull().default('support'), // Puede ser 'user' o 'admin'
  // Nuevo campo para marcar si el mensaje fue leído por el destinatario (usuario)
  isRead: boolean('is_read').notNull().default(false),
});

//Tabla de parametros
export const parametros = pgTable('parametros', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description').notNull(),
  porcentaje: integer('porcentaje').notNull(),
  numberOfActivities: integer('number_of_activities').default(0).notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .default(sql`NULL`),
});

// Tabla de plantillas de parámetros
export const parameterTemplates = pgTable('parameter_templates', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  totalPercentage: integer('total_percentage').notNull().default(0),
  courseId: integer('course_id')
    .references(() => courses.id)
    .default(sql`NULL`),
  creatorId: text('creator_id')
    .references(() => users.id)
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tabla de relación entre plantillas y parámetros
export const templateParametros = pgTable('template_parametros', {
  id: serial('id').primaryKey(),
  templateId: integer('template_id')
    .references(() => parameterTemplates.id)
    .notNull(),
  parametroId: integer('parametro_id')
    .references(() => parametros.id)
    .notNull(),
  order: integer('order').notNull().default(0),
});

export const programas = pgTable('programas', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  coverImageKey: text('cover_image_key'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  creatorId: text('creator_id')
    .references(() => users.id)
    .notNull(),
  rating: real('rating').default(0),
  categoryid: integer('categoryid')
    .references(() => categories.id)
    .notNull(),
  price: integer('price').notNull().default(0),
  certificationTypeId: integer('certification_type_id')
    .references(() => certificationTypes.id)
    .default(sql`NULL`),
  visibility: boolean('visibility').default(true),
  idTypesPrograms: integer('id_types_programs').references(
    () => typesPrograms.id
  ),
});

// Tabla de materias
export const materias = pgTable('materias', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  programaId: integer('programa_id').references(() => programas.id),
  courseid: integer('courseid').references(() => courses.id), // courseid can be null
});

export const courseTypes = pgTable('course_types', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  description: text('description'),
  requiredSubscriptionLevel: varchar('required_subscription_level', {
    length: 255,
    enum: ['none', 'pro', 'premium'],
  }).notNull(),
  isPurchasableIndividually: boolean('is_purchasable_individually').default(
    false
  ),
  price: integer('price'),
  metaPixelId: text('meta_pixel_id'), // Pixel Meta/Facebook dinámico por plan
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const materiaGrades = pgTable(
  'materia_grades',
  {
    id: serial('id').primaryKey(),
    materiaId: integer('materia_id')
      .references(() => materias.id)
      .notNull(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    grade: real('grade').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.materiaId, table.userId] }),
    unique('uniq_materia_user').on(table.materiaId, table.userId),
  ]
);

export const parameterGrades = pgTable(
  'parameter_grades',
  {
    id: serial('id').primaryKey(),
    parameterId: integer('parametro_id')
      .references(() => parametros.id)
      .notNull(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    grade: real('grade').notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [unique('uniq_parameter_user').on(table.parameterId, table.userId)]
);

// Tabla de credenciales de usuario
export const userCredentials = pgTable('user_credentials', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  password: text('password').notNull(),
  clerkUserId: text('clerk_user_id').notNull(),
  email: text('email').notNull(),
});

// Tabla de certificados
export const certificates = pgTable('certificates', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  // courseId puede ser nulo para soportar certificados de programas
  courseId: integer('course_id')
    .references(() => courses.id)
    .default(sql`NULL`),
  // Programa opcional cuando el certificado pertenece a un programa
  programaId: integer('programa_id')
    .references(() => programas.id)
    .default(sql`NULL`),
  grade: real('grade').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  // Puedes agregar un código público para validación si lo deseas
  publicCode: varchar('public_code', { length: 32 }),
  studentName: varchar('student_name', { length: 255 }), // <-- Nuevo campo para el nombre original
});

// Relaciones de programas
export const programasRelations = relations(programas, ({ one, many }) => ({
  creator: one(users, {
    fields: [programas.creatorId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [programas.categoryid],
    references: [categories.id],
  }),
  certificationType: one(certificationTypes, {
    fields: [programas.certificationTypeId],
    references: [certificationTypes.id],
  }),
  typeProgram: one(typesPrograms, {
    fields: [programas.idTypesPrograms],
    references: [typesPrograms.id],
  }),
  materias: many(materias),
}));

// Relaciones de materias
export const materiasRelations = relations(materias, ({ one }) => ({
  programa: one(programas, {
    fields: [materias.programaId],
    references: [programas.id],
  }),
  curso: one(courses, {
    fields: [materias.courseid], // Changed from courseId to courseid
    references: [courses.id],
  }),
}));

// Add courses relations for materias
export const coursesRelations = relations(courses, ({ many, one }) => ({
  lessons: many(lessons),
  enrollments: many(enrollments),
  forums: many(forums),
  creator: one(users, {
    fields: [courses.creatorId],
    references: [users.id],
    relationName: 'createdCourses',
  }),
  modalidad: one(modalidades, {
    fields: [courses.modalidadesid],
    references: [modalidades.id],
  }),
  nivel: one(nivel, {
    fields: [courses.nivelid],
    references: [nivel.id],
  }),
  category: one(categories, {
    fields: [courses.categoryid],
    references: [categories.id],
  }),
  coursesTaken: many(coursesTaken),
  materias: many(materias), // Asegurarnos que esta relación está presente
  courseType: one(courseTypes, {
    fields: [courses.courseTypeId],
    references: [courseTypes.id],
  }),
  certificationType: one(certificationTypes, {
    fields: [courses.certificationTypeId],
    references: [certificationTypes.id],
  }),
  scheduleOption: one(scheduleOptions, {
    fields: [courses.scheduleOptionId],
    references: [scheduleOptions.id],
  }),
  spaceOption: one(spaceOptions, {
    fields: [courses.spaceOptionId],
    references: [spaceOptions.id],
  }),
  typeCourse: one(typesCourses, {
    fields: [courses.idTypesCourses],
    references: [typesCourses.id],
  }),
}));

// Tabla de notas
export const notas = pgTable('notas', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  materiaId: integer('materia_id')
    .references(() => materias.id)
    .notNull(),
  nota: real('nota').notNull(),
});

// Relaciones de notas
export const notasRelations = relations(notas, ({ one }) => ({
  user: one(users, {
    fields: [notas.userId],
    references: [users.id],
  }),
  materia: one(materias, {
    fields: [notas.materiaId],
    references: [materias.id],
  }),
}));

// Tabla de inscripción a programas
export const enrollmentPrograms = pgTable('enrollment_programs', {
  id: serial('id').primaryKey(),
  programaId: integer('programa_id')
    .references(() => programas.id)
    .notNull(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
  completed: boolean('completed').default(false),
  // true = creada solo por la sincronización de hojas (se puede borrar sola
  // cuando se quedan sin orígenes). false = manual/legada: nunca se borra.
  creadaPorGrupo: boolean('creada_por_grupo').default(false).notNull(),
});

// Relaciones de enrollmentPrograms
export const enrollmentProgramsRelations = relations(
  enrollmentPrograms,
  ({ one }) => ({
    programa: one(programas, {
      fields: [enrollmentPrograms.programaId],
      references: [programas.id],
    }),
    user: one(users, {
      fields: [enrollmentPrograms.userId],
      references: [users.id],
    }),
  })
);

// Relaciones
export const usersRelations = relations(users, ({ many }) => ({
  enrollments: many(enrollments),
  createdCourses: many(courses),
  preferences: many(preferences),
  scores: many(scores),
  coursesTaken: many(coursesTaken),
  projects: many(projects),
  projectsTaken: many(projectsTaken),
  projectLikes: many(projectLikes),
  projectSaves: many(projectSaves),
  projectFollows: many(projectFollows),
  projectShares: many(projectShares),
  projectComments: many(projectComments),
  projectFeedback: many(projectFeedback),
  userLessonsProgress: many(userLessonsProgress),
  userActivitiesProgress: many(userActivitiesProgress),
}));

export const categoriesRelations = relations(categories, ({ many }) => ({
  courses: many(courses),
  preferences: many(preferences),
  scores: many(scores),
  projects: many(projects),
}));

export const modalidadesRelations = relations(modalidades, ({ many }) => ({
  courses: many(courses),
}));

export const nivelRelations = relations(nivel, ({ many }) => ({
  courses: many(courses),
}));

export const lessonsRelations = relations(lessons, ({ one, many }) => ({
  course: one(courses, {
    fields: [lessons.courseId],
    references: [courses.id],
  }),
  activities: many(activities),
  userLessonsProgress: many(userLessonsProgress),
}));

export const activitiesRelations = relations(activities, ({ one, many }) => ({
  lesson: one(lessons, {
    fields: [activities.lessonsId],
    references: [lessons.id],
  }),
  parametro: one(parametros, {
    fields: [activities.parametroId],
    references: [parametros.id],
  }),
  typeActi: one(typeActi, {
    fields: [activities.typeid],
    references: [typeActi.id],
  }),
  userActivitiesProgress: many(userActivitiesProgress),
}));

export const enrollmentsRelations = relations(enrollments, ({ one }) => ({
  user: one(users, {
    fields: [enrollments.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [enrollments.courseId],
    references: [courses.id],
  }),
}));

export const preferencesRelations = relations(preferences, ({ one }) => ({
  user: one(users, {
    fields: [preferences.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [preferences.categoryid],
    references: [categories.id],
  }),
}));

export const scoresRelations = relations(scores, ({ one }) => ({
  user: one(users, {
    fields: [scores.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [scores.categoryid],
    references: [categories.id],
  }),
}));

export const coursesTakenRelations = relations(coursesTaken, ({ one }) => ({
  user: one(users, {
    fields: [coursesTaken.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [coursesTaken.courseId],
    references: [courses.id],
  }),
}));

export const projectsRelations = relations(projects, ({ one, many }) => ({
  user: one(users, {
    fields: [projects.userId],
    references: [users.id],
  }),
  category: one(categories, {
    fields: [projects.categoryId],
    references: [categories.id],
  }),
  projectType: one(projectTypes, {
    fields: [projects.projectTypeId],
    references: [projectTypes.id],
  }),
  course: one(courses, {
    fields: [projects.courseId],
    references: [courses.id],
  }),
  projectsTaken: many(projectsTaken),
  projectLikes: many(projectLikes),
  projectSaves: many(projectSaves),
  projectFollows: many(projectFollows),
  projectShares: many(projectShares),
  projectComments: many(projectComments),
  projectFeedback: many(projectFeedback),
  specificObjectives: many(specificObjectives),
  addedSections: many(projectAddedSections),
}));

export const projectsTakenRelations = relations(projectsTaken, ({ one }) => ({
  user: one(users, {
    fields: [projectsTaken.userId],
    references: [users.id],
  }),
  project: one(projects, {
    fields: [projectsTaken.projectId],
    references: [projects.id],
  }),
}));

export const projectLikesRelations = relations(projectLikes, ({ one }) => ({
  project: one(projects, {
    fields: [projectLikes.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [projectLikes.userId],
    references: [users.id],
  }),
}));

export const projectSavesRelations = relations(projectSaves, ({ one }) => ({
  project: one(projects, {
    fields: [projectSaves.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [projectSaves.userId],
    references: [users.id],
  }),
}));

export const projectFollowsRelations = relations(projectFollows, ({ one }) => ({
  project: one(projects, {
    fields: [projectFollows.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [projectFollows.userId],
    references: [users.id],
  }),
}));

export const projectSharesRelations = relations(projectShares, ({ one }) => ({
  project: one(projects, {
    fields: [projectShares.projectId],
    references: [projects.id],
  }),
  user: one(users, {
    fields: [projectShares.userId],
    references: [users.id],
  }),
}));

export const projectCommentsRelations = relations(
  projectComments,
  ({ one }) => ({
    project: one(projects, {
      fields: [projectComments.projectId],
      references: [projects.id],
    }),
    user: one(users, {
      fields: [projectComments.userId],
      references: [users.id],
    }),
  })
);

export const projectFeedbackRelations = relations(
  projectFeedback,
  ({ one, many }) => ({
    project: one(projects, {
      fields: [projectFeedback.projectId],
      references: [projects.id],
    }),
    user: one(users, {
      fields: [projectFeedback.userId],
      references: [users.id],
    }),
    parent: one(projectFeedback, {
      fields: [projectFeedback.parentId],
      references: [projectFeedback.id],
      relationName: 'projectFeedbackReplies',
    }),
    replies: many(projectFeedback, {
      relationName: 'projectFeedbackReplies',
    }),
  })
);

export const userLessonsProgressRelations = relations(
  userLessonsProgress,
  ({ one }) => ({
    user: one(users, {
      fields: [userLessonsProgress.userId],
      references: [users.id],
    }),
    lesson: one(lessons, {
      fields: [userLessonsProgress.lessonId],
      references: [lessons.id],
    }),
  })
);

export const userActivitiesProgressRelations = relations(
  userActivitiesProgress,
  ({ one }) => ({
    user: one(users, {
      fields: [userActivitiesProgress.userId],
      references: [users.id],
    }),
    activity: one(activities, {
      fields: [userActivitiesProgress.activityId],
      references: [activities.id],
    }),
  })
);

// Relaciones de foros: forumRelations vive más abajo (tras la declaración de
// guidedProjects) porque necesita referenciar esa tabla.
export const postRelations = relations(posts, ({ one }) => ({
  forum: one(forums, {
    fields: [posts.forumId],
    references: [forums.id],
  }), // Un post pertenece a un foro
  user: one(users, {
    fields: [posts.userId],
    references: [users.id],
  }), // Un post tiene un usuario creador
}));

export const postRepliesRelations = relations(postReplies, ({ one }) => ({
  post: one(posts, {
    fields: [postReplies.postId],
    references: [posts.id],
  }),
  user: one(users, {
    fields: [postReplies.userId],
    references: [users.id],
  }),
}));

export const postLikesRelations = relations(postLikes, ({ one }) => ({
  post: one(posts, {
    fields: [postLikes.postId],
    references: [posts.id],
  }),
  user: one(users, {
    fields: [postLikes.userId],
    references: [users.id],
  }),
}));

export const communityPostsRelations = relations(
  communityPosts,
  ({ one, many }) => ({
    user: one(users, {
      fields: [communityPosts.userId],
      references: [users.id],
    }),
    project: one(projects, {
      fields: [communityPosts.projectId],
      references: [projects.id],
    }),
    comments: many(communityPostComments),
  })
);

// El par `relationName` es obligatorio en una auto-relación de Drizzle: sin
// él, `parent` y `replies` quedan ambiguos y el constructor relacional
// falla. Mismo idioma que `projectFeedbackRelations`.
export const communityPostCommentsRelations = relations(
  communityPostComments,
  ({ one, many }) => ({
    post: one(communityPosts, {
      fields: [communityPostComments.postId],
      references: [communityPosts.id],
    }),
    user: one(users, {
      fields: [communityPostComments.userId],
      references: [users.id],
    }),
    parent: one(communityPostComments, {
      fields: [communityPostComments.parentId],
      references: [communityPostComments.id],
      relationName: 'communityPostCommentReplies',
    }),
    replies: many(communityPostComments, {
      relationName: 'communityPostCommentReplies',
    }),
  })
);

export const userTimeTracking = pgTable('user_time_tracking', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
  date: date('date').defaultNow().notNull(),
  timeSpent: integer('time_spent').default(0).notNull(),
});

export const anuncios = pgTable('anuncios', {
  id: serial('id').primaryKey(),
  titulo: text('titulo').notNull(),
  descripcion: text('descripcion').notNull(),
  cover_image_key: text('cover_image_key').notNull(),
  activo: boolean('activo').default(true),
  tipo_destinatario: text('tipo_destinatario').notNull().default('todos'), // Puede ser 'todos', 'cursos', 'programas', 'custom'
});

export const anunciosCursos = pgTable('anuncios_cursos', {
  id: serial('id').primaryKey(),
  anuncioId: integer('anuncio_id')
    .references(() => anuncios.id)
    .notNull(),
  courseId: integer('course_id')
    .references(() => courses.id)
    .notNull(),
});

export const anunciosProgramas = pgTable('anuncios_programas', {
  id: serial('id').primaryKey(),
  anuncioId: integer('anuncio_id')
    .references(() => anuncios.id)
    .notNull(),
  programaId: integer('programa_id') // Reemplaza esto con la clave de la tabla de programas
    .notNull(),
});

export const anunciosUsuarios = pgTable('anuncios_usuarios', {
  id: serial('id').primaryKey(),
  anuncioId: integer('anuncio_id')
    .references(() => anuncios.id)
    .notNull(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
});

export const courseTypesRelations = relations(courseTypes, ({ many }) => ({
  courses: many(courses),
}));

export const materiaGradesRelations = relations(materiaGrades, ({ one }) => ({
  materia: one(materias, {
    fields: [materiaGrades.materiaId],
    references: [materias.id],
  }),
  user: one(users, {
    fields: [materiaGrades.userId],
    references: [users.id],
  }),
}));

export const ticketAssignees = pgTable(
  'ticket_assignees',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .notNull()
      .references(() => tickets.id, { onDelete: 'cascade' }),
    userId: text('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow(),
  },
  (table) => [
    uniqueIndex('ticket_assignees_ticket_user_unique').on(
      table.ticketId,
      table.userId
    ),
  ]
);

export const ticketsRelations = relations(tickets, ({ one, many }) => ({
  creator: one(users, {
    fields: [tickets.creatorId],
    references: [users.id],
  }),
  assignees: many(ticketAssignees),
  comments: many(ticketComments),
}));

export const ticketAssigneesRelations = relations(
  ticketAssignees,
  ({ one }) => ({
    ticket: one(tickets, {
      fields: [ticketAssignees.ticketId],
      references: [tickets.id],
    }),
    user: one(users, {
      fields: [ticketAssignees.userId],
      references: [users.id],
    }),
  })
);

export const ticketCommentsRelations = relations(ticketComments, ({ one }) => ({
  ticket: one(tickets, {
    fields: [ticketComments.ticketId],
    references: [tickets.id],
  }),
  user: one(users, {
    fields: [ticketComments.userId],
    references: [users.id],
  }),
}));

// Tabla de conversaciones
export const conversations = pgTable('conversations', {
  id: serial('id').primaryKey(),
  senderId: text('sender_id')
    .references(() => users.id)
    .notNull(),
  status: text('status', { enum: ['activo', 'cerrado'] })
    .default('activo')
    .notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  title: text('title').notNull(),
  fechaPrograma: date('fecha_programa').notNull(), // renombrado
  fechaRealPago: date('fecha_real_pago'), // nueva columna, nullable
  // conversación por curso globalmente. Eso provocaba que varios usuarios
  // compartieran la misma conversación de curso. Se eliminó `.unique()` del
  // schema porque la restricción debe manejarse mediante un índice único
  // compuesto (curso_id, sender_id) si se requiere una conversación por
  // usuario por curso. Aplicar la migración SQL correspondiente en la DB.
  curso_id: integer('curso_id')
    .references(() => courses.id)
    .default(sql`NULL`), // Relación con el curso, ahora puede ser null
});

// Relación de mensajes con conversaciones
export const chat_messages = pgTable('chat_messages', {
  id: serial('id').primaryKey(),
  conversation_id: integer('conversation_id')
    .references(() => conversations.id)
    .notNull(),
  sender: text('sender').notNull(),
  senderId: text('sender_id').references(() => users.id),
  message: text('message').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
  courses_data: jsonb('courses_data').default(sql`NULL`), // Default null explícito y tipado para Drizzle
});

// Tabla de roles secundarios
export const rolesSecundarios = pgTable('roles_secundarios', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  createdAt: timestamp('created_at').defaultNow(),
});

// Tabla de permisos
export const permisos = pgTable('permisos', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(), // Este puede mantenerse como identificador único si lo deseas
  description: text('description'),
  servicio: varchar('servicio', { length: 100 }).notNull(), // Ej: 'cursos', 'usuarios'
  accion: text('accion', {
    enum: [
      'create',
      'read',
      'update',
      'delete',
      'approve',
      'assign',
      'publish',
    ],
  }).notNull(), // Esto establece las acciones válidas
});

// Relación N:M entre roles_secundarios y permisos
export const roleSecundarioPermisos = pgTable(
  'role_secundario_permisos',
  {
    roleId: integer('role_id')
      .references(() => rolesSecundarios.id)
      .notNull(),
    permisoId: integer('permiso_id')
      .references(() => permisos.id)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.roleId, table.permisoId] })]
);

export const userCustomFields = pgTable('user_custom_fields', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  fieldKey: varchar('field_key', { length: 255 }).notNull(),
  fieldValue: text('field_value').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const notifications = pgTable('notifications', {
  id: serial('id').primaryKey(),
  userId: text('user_id').notNull(),
  type: text('type').notNull(),
  title: text('title').notNull(),
  message: text('message').notNull(),
  isRead: boolean('is_read').default(false),
  isMarked: boolean('is_marked').default(false), // <-- nuevo campo para marcar si el usuario la vio
  createdAt: timestamp('created_at').defaultNow(),
  metadata: jsonb('metadata'),
});

// Tabla de entregas de actividades de proyecto
export const projectActivityDeliveries = pgTable(
  'project_activity_deliveries',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => projectActivities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    entregado: boolean('entregado').default(false).notNull(),
    aprobado: boolean('aprobado').default(false).notNull(),
    entregaUrl: text('entrega_url'), // opcional: link a archivo o evidencia (mantener por compatibilidad)

    // Nuevos campos para diferentes tipos de archivos
    documentKey: text('document_key'), // Para documentos (PDF, Word, Excel, etc.)
    documentName: text('document_name'), // Nombre original del documento
    imageKey: text('image_key'), // Para imágenes (JPG, PNG, etc.)
    imageName: text('image_name'), // Nombre original de la imagen
    videoKey: text('video_key'), // Para videos (MP4, AVI, etc.)
    videoName: text('video_name'), // Nombre original del video
    compressedFileKey: text('compressed_file_key'), // Para archivos comprimidos (RAR, ZIP, 7z, etc.)
    compressedFileName: text('compressed_file_name'), // Nombre original del archivo comprimido

    // Metadatos adicionales
    fileTypes: text('file_types'), // JSON string con los tipos de archivos subidos
    totalFiles: integer('total_files').default(0), // Contador total de archivos

    comentario: text('comentario'), // opcional: comentario del usuario
    feedback: text('feedback'), // opcional: comentario del responsable
    entregadoAt: timestamp('entregado_at').defaultNow(),
    aprobadoAt: timestamp('aprobado_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    // Evidence for projects created by Artie: written text, a link or a
    // file the Coach generated, and the Coach review against the expected
    // result. A replaced deliverable updates this same row.
    contentText: text('content_text'),
    linkUrl: text('link_url'),
    source: text('source', { enum: DELIVERY_SOURCES }),
    reviewStatus: text('review_status', { enum: DELIVERY_REVIEW_STATUSES }),
    reviewedAt: timestamp('reviewed_at'),
  },
  (table) => [unique('unique_activity_user').on(table.activityId, table.userId)]
);

// Coach messages saved in an activity chat (reviews, weekly check-ins,
// reminders). `dedupeKey` keeps a scheduled message from being sent twice.
export const projectActivityMessages = pgTable(
  'project_activity_messages',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: integer('activity_id')
      .references(() => projectActivities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    kind: text('kind', { enum: ACTIVITY_MESSAGE_KINDS }).notNull(),
    content: text('content').notNull(),
    dedupeKey: text('dedupe_key'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    readAt: timestamp('read_at'),
  },
  (table) => [
    uniqueIndex('project_activity_messages_dedupe_idx').on(table.dedupeKey),
    index('project_activity_messages_activity_idx').on(
      table.activityId,
      table.createdAt
    ),
  ]
);

// Weekly check-in answers kept as commitments; the latest one is current.
export const projectCommitments = pgTable(
  'project_commitments',
  {
    id: serial('id').primaryKey(),
    projectId: integer('project_id')
      .references(() => projects.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: integer('activity_id').references(() => projectActivities.id, {
      onDelete: 'set null',
    }),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    progress: text('progress'),
    blockers: text('blockers'),
    commitment: text('commitment').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    index('project_commitments_project_idx').on(
      table.projectId,
      table.createdAt
    ),
  ]
);

// Relaciones para projectActivityDeliveries
export const projectActivityDeliveriesRelations = relations(
  projectActivityDeliveries,
  ({ one }) => ({
    activity: one(projectActivities, {
      fields: [projectActivityDeliveries.activityId],
      references: [projectActivities.id],
    }),
    user: one(users, {
      fields: [projectActivityDeliveries.userId],
      references: [users.id],
    }),
  })
);

export const courseCourseTypes = pgTable(
  'course_course_types',
  {
    courseId: integer('course_id')
      .references(() => courses.id)
      .notNull(),
    courseTypeId: integer('course_type_id')
      .references(() => courseTypes.id)
      .notNull(),
  },
  (table) => [primaryKey({ columns: [table.courseId, table.courseTypeId] })]
);

export const courseCourseTypesRelations = relations(
  courseCourseTypes,
  ({ one }) => ({
    course: one(courses, {
      fields: [courseCourseTypes.courseId],
      references: [courses.id],
    }),
    courseType: one(courseTypes, {
      fields: [courseCourseTypes.courseTypeId],
      references: [courseTypes.id],
    }),
  })
);

// Tabla de solicitudes de participación en proyectos
export const projectParticipationRequests = pgTable(
  'project_participation_requests',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    projectId: integer('project_id')
      .references(() => projects.id)
      .notNull(),
    requestType: text('request_type', {
      enum: ['participation', 'resignation'],
    })
      .default('participation')
      .notNull(), // Nuevo campo para el tipo de solicitud
    status: text('status', {
      enum: ['pending', 'approved', 'rejected'],
    })
      .default('pending')
      .notNull(),
    requestMessage: text('request_message'), // Mensaje opcional del solicitante
    responseMessage: text('response_message'), // Mensaje opcional del responsable del proyecto
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
    respondedAt: timestamp('responded_at'),
    respondedBy: text('responded_by').references(() => users.id), // Quien respondió la solicitud
  }
);

// Relaciones para projectParticipationRequests
export const projectParticipationRequestsRelations = relations(
  projectParticipationRequests,
  ({ one }) => ({
    user: one(users, {
      fields: [projectParticipationRequests.userId],
      references: [users.id],
    }),
    project: one(projects, {
      fields: [projectParticipationRequests.projectId],
      references: [projects.id],
    }),
    responder: one(users, {
      fields: [projectParticipationRequests.respondedBy],
      references: [users.id],
    }),
  })
);
// Añadir esta nueva relación cerca de las demás relaciones
export const certificatesRelations = relations(certificates, ({ one }) => ({
  user: one(users, {
    fields: [certificates.userId],
    references: [users.id],
  }),
  course: one(courses, {
    fields: [certificates.courseId],
    references: [courses.id],
  }),
  programa: one(programas, {
    fields: [certificates.programaId],
    references: [programas.id],
  }),
}));

export const classMeetings = pgTable('class_meetings', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id')
    .notNull()
    .references(() => courses.id),
  title: varchar('title', { length: 255 }).notNull(),
  // Las columnas reales NO llevan zona horaria: guardan el instante en UTC
  // como valor "desnudo". Declararlas con `withTimezone: true` hacía que al
  // leerlas se interpretaran en la zona del proceso, corriendo la hora 5
  // horas. Con `false`, Drizzle las lee como UTC y el viaje es exacto.
  startDateTime: timestamp('start_datetime', { withTimezone: false }).notNull(),
  endDateTime: timestamp('end_datetime', { withTimezone: false }).notNull(),
  // NOT NULL en la base: para "sin enlace" se guarda cadena vacía, no null.
  joinUrl: varchar('join_url', { length: 1024 }).notNull(),
  weekNumber: integer('week_number'),
  createdAt: timestamp('created_at').defaultNow(),
  meetingId: varchar('meeting_id', { length: 255 }).notNull(),
  video_key: varchar('video_key', { length: 255 }),
  video_key_2: varchar('video_key_2', { length: 255 }),
  videoUrlExt: text('video_url_ext'),
  progress: integer('progress'),
});
export const comercials = pgTable('comercials', {
  id: serial('id').primaryKey(),
  contact: text('contact').notNull(),
});

export const dates = pgTable('dates', {
  id: serial('id').primaryKey(),
  startDate: date('start_date').notNull(),
});

// 🆕 Datos de inscripción no presentes en `users` + llaves de S3
export const userInscriptionDetails = pgTable('user_inscription_details', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),

  // Campos “extra” (no duplicados en users)
  identificacionTipo: text('identificacion_tipo').notNull(),
  identificacionNumero: text('identificacion_numero').notNull(),
  nivelEducacion: text('nivel_educacion').notNull(),
  tieneAcudiente: text('tiene_acudiente'), // 'Sí' | 'No'
  acudienteNombre: text('acudiente_nombre'),
  acudienteContacto: text('acudiente_contacto'),
  acudienteEmail: text('acudiente_email'),
  programa: text('programa').notNull(),
  fechaInicio: text('fecha_inicio').notNull(),
  comercial: text('comercial'),
  sede: text('sede').notNull(),
  horario: text('horario').notNull(),
  pagoInscripcion: text('pago_inscripcion').notNull(), // 'Sí' | 'No'
  pagoCuota1: text('pago_cuota1').notNull(), // 'Sí' | 'No'
  modalidad: text('modalidad').notNull(), // 'Virtual' | 'Presencial'
  numeroCuotas: text('numero_cuotas').notNull(),

  // 🗂️ Claves S3 de los documentos
  idDocKey: text('id_doc_key'), // Documento de identidad
  utilityBillKey: text('utility_bill_key'), // Recibo servicio público
  diplomaKey: text('diploma_key'), // Acta/Bachiller o Noveno
  pagareKey: text('pagare_key'), // Pagaré

  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const horario = pgTable('horario', {
  id: serial('id').primaryKey(),
  schedule: text('contact').notNull(),
});

// ✅ Nueva tabla para opciones de horarios (reemplaza texto simple)
export const scheduleOptions = pgTable('schedule_options', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(), // ej: "Mañana (8:00 - 12:00)"
  description: text('description'),
  startTime: varchar('start_time', { length: 5 }), // ej: "08:00"
  endTime: varchar('end_time', { length: 5 }), // ej: "12:00"
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// ✅ Nueva tabla para opciones de espacios (reemplaza texto simple)
export const spaceOptions = pgTable('space_options', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(), // ej: "Sede Centro"
  description: text('description'),
  location: text('location'), // ej: "Calle 10 # 5-50, Bogotá"
  capacity: integer('capacity'), // Capacidad máxima
  isActive: boolean('is_active').default(true),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const projectInvitations = pgTable('project_invitations', {
  id: serial('id').primaryKey(),
  invitedUserId: text('invited_user_id')
    .references(() => users.id)
    .notNull(),
  projectId: integer('project_id')
    .references(() => projects.id)
    .notNull(),
  invitedByUserId: text('invited_by_user_id')
    .references(() => users.id)
    .notNull(),
  status: text('status', {
    enum: ['pending', 'accepted', 'rejected'],
  })
    .default('pending')
    .notNull(),
  invitationMessage: text('invitation_message'),
  responseMessage: text('response_message'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
  respondedAt: timestamp('responded_at'),
});

// Relaciones para projectInvitations
export const projectInvitationsRelations = relations(
  projectInvitations,
  ({ one }) => ({
    invitedUser: one(users, {
      fields: [projectInvitations.invitedUserId],
      references: [users.id],
    }),
    project: one(projects, {
      fields: [projectInvitations.projectId],
      references: [projects.id],
    }),
    invitedByUser: one(users, {
      fields: [projectInvitations.invitedByUserId],
      references: [users.id],
    }),
  })
);
// Gestión de cartera por usuario (estado y comprobante opcional)
export const userCartera = pgTable('user_cartera', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  status: text('status', { enum: ['activo', 'inactivo'] })
    .notNull()
    .default('inactivo'),
  receiptKey: text('receipt_key'),
  receiptName: text('receipt_name'),
  // opcional: guarda URL directa si la necesitas (puedes reconstruirla con el BUCKET público)
  receiptUrl: text('receipt_url'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sede = pgTable('sede', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
});

// Tabla de pagos
export const pagos = pgTable('pagos', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  programaId: integer('programa_id').references(() => programas.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
  concepto: varchar('concepto', { length: 100 }).notNull(),
  nroPago: integer('nro_pago').notNull(),
  // fecha eliminada, solo fechaPrograma y fechaRealPago
  fechaPrograma: date('fecha_programa').notNull(), // nueva columna
  fechaRealPago: date('fecha_real_pago'), // nueva columna, nullable
  metodo: varchar('metodo', { length: 50 }).notNull(),
  valor: integer('valor').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  receiptKey: varchar('receipt_key', { length: 255 }),
  receiptUrl: varchar('receipt_url', { length: 512 }),
  receiptName: varchar('receipt_name', { length: 255 }),
  receiptUploadedAt: timestamp('receipt_uploaded_at', { withTimezone: true }),

  // ✅ Estado de verificación del comprobante
  receiptVerified: boolean('receipt_verified').notNull().default(false),
  receiptVerifiedAt: timestamp('receipt_verified_at', { withTimezone: true }),
  receiptVerifiedBy: text('receipt_verified_by').references(() => users.id),

  // 📎 (Opcional) archivo “verificado”/validado (por ejemplo, versión sellada)
  verifiedReceiptKey: varchar('verified_receipt_key', { length: 255 }),
  verifiedReceiptUrl: varchar('verified_receipt_url', { length: 512 }),
  verifiedReceiptName: varchar('verified_receipt_name', { length: 255 }),
});

// 🆕 Historial de verificaciones de comprobantes (tabla intermedia)
export const pagoVerificaciones = pgTable('pago_verificaciones', {
  id: serial('id').primaryKey(),
  pagoId: integer('pago_id')
    .references(() => pagos.id, { onDelete: 'cascade' })
    .notNull(),
  verifiedBy: text('verified_by').references(() => users.id), // ← ahora NULLABLE
  notes: text('notes'),
  fileKey: varchar('file_key', { length: 255 }),
  fileUrl: varchar('file_url', { length: 512 }),
  fileName: varchar('file_name', { length: 255 }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const userProgramPrice = pgTable('user_program_price', {
  id: serial('id').primaryKey(),
  userId: text('user_id')
    .references(() => users.id)
    .notNull(),
  programaId: integer('programa_id')
    .references(() => programas.id)
    .notNull(),
  price: decimal('price', { precision: 12, scale: 2 })
    .notNull()
    .default('150000'),
  numCuotas: integer('num_cuotas').notNull().default(12),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const userProgramPriceRelations = relations(
  userProgramPrice,
  ({ one }) => ({
    user: one(users, {
      fields: [userProgramPrice.userId],
      references: [users.id],
    }),
    programa: one(programas, {
      fields: [userProgramPrice.programaId],
      references: [programas.id],
    }),
  })
);

export const waMessages = pgTable(
  'wa_messages',
  {
    id: serial('id').primaryKey(),
    metaMessageId: text('meta_message_id'),
    waid: varchar('waid', { length: 32 }).notNull(),
    name: text('name'),
    direction: varchar('direction', { length: 16 }).notNull(),
    msgType: varchar('msg_type', { length: 32 }).notNull(),
    body: text('body'),
    tsMs: bigint('ts_ms', { mode: 'number' }).notNull(),
    raw: jsonb('raw'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow(),
    mediaId: text('media_id'),
    mediaType: text('media_type'),
    fileName: text('file_name'),
    session: varchar('session', { length: 50 }).default('soporte'), // 👈 AGREGAR ESTA LÍNEA
  },
  // Cambia el objeto por un array para evitar el warning deprecado
  (t) => [
    index('wa_messages_waid_ts_idx').on(t.waid, t.tsMs),
    uniqueIndex('wa_messages_meta_unique').on(t.metaMessageId),
  ]
);

// =========================
// Etiquetas para WhatsApp
// =========================
export const waTags = pgTable(
  'wa_tags',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 64 }).notNull(),
    color: varchar('color', { length: 16 }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [uniqueIndex('wa_tags_name_unique').on(t.name)]
);

/**
 * Relación N:M entre WAID (conversación) y etiqueta.
 * Usamos waid directamente para NO tocar nada de tu modelo actual.
 */
export const waConversationTags = pgTable(
  'wa_conversation_tags',
  {
    waid: varchar('waid', { length: 32 }).notNull(),
    tagId: integer('tag_id')
      .notNull()
      .references(() => waTags.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.waid, t.tagId] }),
    index('wa_ct_w_idx').on(t.waid),
    index('wa_ct_t_idx').on(t.tagId),
  ]
);

// Tabla requerida por n8n para Chat Memory
export const n8nChatHistories = pgTable('n8n_chat_histories', {
  id: serial('id').primaryKey(),
  session_id: varchar('session_id', { length: 255 }).notNull(),
  role: varchar('role', { length: 50 }).notNull(), // 'user' | 'assistant'
  content: text('content').notNull(),
  created_at: timestamp('created_at').defaultNow().notNull(),
});

// Tabla para borradores de proyectos
export const project_drafts = pgTable('project_drafts', {
  id: serial('id').primaryKey(),
  user_id: text('user_id')
    .references(() => users.id)
    .notNull(),
  data: jsonb('data').notNull(), // JSON con el borrador parcial
  project_step: text('project_step'), // e.g. 'problema', 'objetivos_especificos'
  created_at: timestamp('created_at').defaultNow().notNull(),
  updated_at: timestamp('updated_at').defaultNow().notNull(),
});

export const emailLogs = pgTable('email_logs', {
  id: serial('id').primaryKey(),
  userId: text('user_id').references(() => users.id),
  email: text('email').notNull(),
  emailType: text('email_type', {
    enum: ['welcome', 'academic_notification', 'other'],
  }).notNull(),
  subject: text('subject').notNull(),
  status: text('status', {
    enum: ['success', 'failed'],
  }).notNull(),
  errorMessage: text('error_message'),
  errorDetails: jsonb('error_details'),
  recipientName: text('recipient_name'),
  metadata: jsonb('metadata'), // Para datos adicionales como programa, comercial, etc.
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const emailLogsRelations = relations(emailLogs, ({ one }) => ({
  user: one(users, {
    fields: [emailLogs.userId],
    references: [users.id],
  }),
}));

// ✅ Logs de entrega de credenciales (bienvenida)
export const credentialsDeliveryLogs = pgTable(
  'credentials_delivery_logs',
  {
    id: serial('id').primaryKey(),

    // opcional pero útil para trazabilidad
    userId: text('user_id').references(() => users.id, {
      onDelete: 'set null',
    }),

    // campos pedidos
    usuario: text('usuario').notNull(),
    contrasena: text('contrasena'), // nullable si no se generó
    correo: text('correo').notNull(),
    nota: text('nota').notNull(),

    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('credentials_delivery_logs_email_idx').on(t.correo),
    index('credentials_delivery_logs_created_idx').on(t.createdAt),
  ]
);

// ✅ Tabla de registros de acceso (entrada/salida)
export const accessLogs = pgTable(
  'access_logs',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    entryTime: timestamp('entry_time', { withTimezone: true }).notNull(),
    exitTime: timestamp('exit_time', { withTimezone: true }),
    // Metadata adicional
    subscriptionStatus: text('subscription_status'), // 'active' | 'inactive' al momento del acceso
    esp32Status: text('esp32_status'), // 'success' | 'error' | 'timeout' | null
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('access_logs_user_idx').on(t.userId),
    index('access_logs_entry_idx').on(t.entryTime),
  ]
);

/**
 * Intentos de verificación facial en el control de acceso.
 *
 * Tabla aparte de `access_logs` a propósito: allí `entryTime` es obligatorio y
 * la app deduce quién está dentro por la ausencia de `exitTime`. Un intento
 * denegado guardado ahí contaría como una entrada real.
 */
export const faceVerificationAttempts = pgTable(
  'face_verification_attempts',
  {
    id: serial('id').primaryKey(),
    /** Null si no se llegó a identificar a nadie. */
    userId: text('user_id').references(() => users.id),
    /** Lo que tecleó el operador: cédula, correo o nombre. */
    searchTerm: text('search_term'),
    granted: boolean('granted').notNull(),
    /** Distancia euclídea entre descriptores; menor es más parecido. */
    distance: real('distance'),
    /** 'sin_rostro' | 'sin_referencia' | 'no_coincide' */
    reason: text('reason'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('face_attempts_user_idx').on(t.userId),
    index('face_attempts_created_idx').on(t.createdAt),
  ]
);

export const accessLogsRelations = relations(accessLogs, ({ one }) => ({
  user: one(users, {
    fields: [accessLogs.userId],
    references: [users.id],
  }),
}));

// ✅ Tabla de Tipos de Proyecto
export const projectTypes = pgTable('project_types', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull().unique(),
  description: text('description'),
  icon: varchar('icon', { length: 50 }), // Icono del tipo de proyecto
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ✅ Tabla de Fases del Proyecto
export const projectPhases = pgTable('project_phases', {
  id: serial('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull().unique(),
  description: text('description'),
  isActive: boolean('is_active').default(true).notNull(),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// ✅ Tabla intermedia: Asignación de fases a tipos de proyecto
export const projectTypePhases = pgTable(
  'project_type_phases',
  {
    id: serial('id').primaryKey(),
    projectTypeId: integer('project_type_id')
      .references(() => projectTypes.id, { onDelete: 'cascade' })
      .notNull(),
    phaseId: integer('phase_id')
      .references(() => projectPhases.id, { onDelete: 'cascade' })
      .notNull(),
    order: integer('order').notNull().default(1),
    isRequired: boolean('is_required').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    unique('unique_project_type_phase').on(table.projectTypeId, table.phaseId),
    unique('unique_project_type_order').on(table.projectTypeId, table.order),
  ]
);

// ✅ Relaciones para projectTypes
export const projectTypesRelations = relations(projectTypes, ({ many }) => ({
  typePhases: many(projectTypePhases),
  projects: many(projects), // Relación con proyectos
}));

// ✅ Relaciones para projectPhases
export const projectPhasesRelations = relations(projectPhases, ({ many }) => ({
  typePhases: many(projectTypePhases),
}));

// ✅ Relaciones para projectTypePhases
export const projectTypePhasesRelations = relations(
  projectTypePhases,
  ({ one }) => ({
    projectType: one(projectTypes, {
      fields: [projectTypePhases.projectTypeId],
      references: [projectTypes.id],
    }),
    phase: one(projectPhases, {
      fields: [projectTypePhases.phaseId],
      references: [projectPhases.id],
    }),
  })
);

// ✅ Tabla de mensajes de WhatsApp programados
export const scheduledWhatsAppMessages = pgTable(
  'scheduled_whatsapp_messages',
  {
    id: serial('id').primaryKey(),
    templateName: text('template_name'), // Nombre de la plantilla si aplica
    phoneNumbers: jsonb('phone_numbers').notNull(), // Array de números de teléfono como JSON
    messageText: text('message_text').notNull(), // Texto del mensaje
    variables: jsonb('variables'), // Variables si es plantilla como JSON
    waSubjectText: text('wa_subject_text'), // Título opcional
    scheduledTime: timestamp('scheduled_time', {
      withTimezone: true,
    }).notNull(), // Fecha y hora programada
    status: text('status', {
      enum: ['pending', 'sent', 'failed', 'cancelled'],
    })
      .default('pending')
      .notNull(), // Estado del envío
    sentAt: timestamp('sent_at', { withTimezone: true }), // Cuando se envió (null si no se ha enviado)
    errorMessage: text('error_message'), // Mensaje de error si falló
    codigoPais: varchar('codigo_pais', { length: 10 }).notNull().default('+57'), // Código de país
    userId: text('user_id').references(() => users.id), // Usuario que programó el mensaje
    // ✅ Campos de recurrencia
    recurrence: text('recurrence').default('no-repeat'), // Tipo de recurrencia
    recurrenceConfig: jsonb('recurrence_config'), // Configuración personalizada de recurrencia
    parentId: integer('parent_id'), // ID del mensaje padre si es una instancia recurrente
    isRecurring: boolean('is_recurring').default(false), // Si es un mensaje recurrente
    lastOccurrence: timestamp('last_occurrence', { withTimezone: true }), // Última vez que se generó una instancia
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  }
);

// ✅ Relaciones para scheduled WhatsApp messages
export const scheduledWhatsAppMessagesRelations = relations(
  scheduledWhatsAppMessages,
  ({ one }) => ({
    user: one(users, {
      fields: [scheduledWhatsAppMessages.userId],
      references: [users.id],
    }),
  })
);
/**
 * 🧠 EMBEDDINGS VECTORIALES PARA BÚSQUEDA SEMÁNTICA
 * Almacena embeddings de documentos de cursos para RAG
 */

// Tabla para almacenar embeddings vectoriales de documentos
export const documentEmbeddings = pgTable(
  'document_embeddings',
  {
    // ID único del documento
    id: serial('id').primaryKey(),

    // Dueño del embedding. Es exactamente uno de los dos: o pertenece a un
    // curso, o a un proyecto guiado. La base lo garantiza con el CHECK
    // `document_embeddings_owner_check`.
    courseId: integer('course_id').references(() => courses.id, {
      onDelete: 'cascade',
    }),

    projectId: integer('project_id').references(() => guidedProjects.id, {
      onDelete: 'cascade',
    }),

    // Contenido del documento/chunk
    content: text('content').notNull(),

    // Vector de embedding (1536 dimensiones para text-embedding-3-small)
    embedding: vector('embedding', { dimensions: 1536 }).notNull(),

    // Metadatos en JSON (página, sección, autor, etc.)
    metadata: text('metadata').default('{}'), // JSON como string

    // Fuente del documento (PDF, DOCX, TXT, URL, etc.)
    source: text('source').notNull(),

    // Orden del chunk dentro del documento (para reconstruir contexto)
    chunkIndex: integer('chunk_index').notNull(),

    // Timestamps
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (table) => [
    // Índices para búsquedas por dueño
    index('document_embeddings_course_id_idx').on(table.courseId),
    index('document_embeddings_project_id_idx').on(table.projectId),

    // Los índices únicos son PARCIALES (uno por dueño) y viven en la
    // migración 0011. No se declaran acá porque drizzle-kit no modela
    // índices con cláusula WHERE: declararlos sin el filtro haría que un
    // `generate` posterior intente reemplazarlos por uno global, que no
    // sirve (en Postgres NULL nunca es igual a NULL, así que no evitaría
    // duplicados en las filas de proyecto).
  ]
);

/**
 * Tabla para registrar el procesamiento de documentos
 * Útil para tracking y logging de operaciones
 */
export const embeddingProcessingLog = pgTable('embedding_processing_log', {
  id: serial('id').primaryKey(),
  courseId: integer('course_id')
    .references(() => courses.id, { onDelete: 'cascade' })
    .notNull(),
  documentName: text('document_name').notNull(),
  status: text('status', {
    enum: ['pending', 'processing', 'completed', 'failed'],
  })
    .default('pending')
    .notNull(),
  totalChunks: integer('total_chunks').notNull(),
  processedChunks: integer('processed_chunks').default(0),
  error: text('error'),
  startedAt: timestamp('started_at', { withTimezone: true }).defaultNow(),
  completedAt: timestamp('completed_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Relaciones para documentEmbeddings
export const documentEmbeddingsRelations = relations(
  documentEmbeddings,
  ({ one }) => ({
    course: one(courses, {
      fields: [documentEmbeddings.courseId],
      references: [courses.id],
    }),
    guidedProject: one(guidedProjects, {
      fields: [documentEmbeddings.projectId],
      references: [guidedProjects.id],
    }),
  })
);

// Tabla de secciones personalizadas de proyectos
export const projectAddedSections = pgTable('project_added_sections', {
  id: serial('id').primaryKey(),
  projectId: integer('project_id')
    .references(() => projects.id, { onDelete: 'cascade' })
    .notNull(),
  sectionId: varchar('section_id', { length: 255 }).notNull(), // ej: 'justificacion', 'custom-123456789'
  sectionName: varchar('section_name', { length: 255 }).notNull(), // ej: 'Justificación', 'Mi sección personalizada'
  sectionContent: text('section_content').notNull(), // Contenido de la sección
  isCustom: boolean('is_custom').default(false).notNull(), // True si es personalizada
  displayOrder: integer('display_order').default(0).notNull(), // Orden de visualización
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Relaciones para projectAddedSections
export const projectAddedSectionsRelations = relations(
  projectAddedSections,
  ({ one }) => ({
    project: one(projects, {
      fields: [projectAddedSections.projectId],
      references: [projects.id],
    }),
  })
);

// Relaciones para embeddingProcessingLog
export const embeddingProcessingLogRelations = relations(
  embeddingProcessingLog,
  ({ one }) => ({
    course: one(courses, {
      fields: [embeddingProcessingLog.courseId],
      references: [courses.id],
    }),
  })
);

export const typesCourses = pgTable('types_courses', {
  id: serial('id').primaryKey(),
  type: varchar('type', { length: 255 }).notNull(),
});

export const typesPrograms = pgTable('types_programs', {
  id: serial('id').primaryKey(),
  type: varchar('type', { length: 255 }).notNull(),
});

// Tabla principal - Proyecto Guiado
export const guidedProjects = pgTable('guided_projects', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  subtitle: varchar('subtitle', { length: 255 }), // 👈 nuevo campo - segundo título
  description: text('description'),
  coverImageKey: text('cover_image_key'),
  coverVideoKey: text('cover_video_key'),
  categoryId: integer('category_id')
    .references(() => categories.id)
    .notNull(),
  instructor: text('instructor')
    .references(() => users.id)
    .notNull(),
  creatorId: text('creator_id')
    .references(() => users.id)
    .notNull(),
  rating: real('rating').default(0),
  modalidadId: integer('modalidad_id')
    .references(() => modalidades.id)
    .notNull(),
  nivelId: integer('nivel_id')
    .references(() => nivel.id)
    .notNull(),
  courseTypeId: integer('course_type_id')
    .references(() => courseTypes.id)
    .default(sql`NULL`),
  typeCourseId: integer('type_course_id')
    .references(() => typesCourses.id)
    .default(sql`NULL`),
  certificationTypeId: integer('certification_type_id')
    .references(() => certificationTypes.id)
    .default(sql`NULL`),
  individualPrice: integer('individual_price'),
  // Pago unitario: se vende suelto por PayU, sin depender de un plan. Es una
  // bandera propia y no `courseTypeId -> courseTypes.isPurchasableIndividually`
  // a propósito: ese campo apunta a la tabla de tipos de CURSO, y los
  // proyectos guiados que ya tienen precio lo traen en NULL, así que hoy la
  // intención de venta no se puede leer de forma fiable desde esta tabla.
  isIndividualPurchase: boolean('is_individual_purchase')
    .default(false)
    .notNull(),
  requiresProgram: boolean('requires_program').default(false),
  isActive: boolean('is_active').default(true),
  isTop: boolean('is_top').default(false),
  isFeatured: boolean('is_featured').default(false),
  visibility: boolean('visibility').default(true),
  metaPixelId: text('meta_pixel_id'),
  problemStatement: text('problem_statement'),
  howItWorks: text('how_it_works'),
  whatYouWillBuild: text('what_you_will_build'),
  prerequisites: text('prerequisites'),
  techStack: text('tech_stack'),
  deliverablesDescription: text('deliverables_description'),
  studentsCount: integer('students_count').default(0),
  contentHours: integer('content_hours').default(0),
  repositoryUrl: text('repository_url'),
  // Descripción de la constancia verificable, editable por proyecto. Si es
  // null, la UI muestra el párrafo genérico por defecto.
  certificateDescription: text('certificate_description'),
  // Preguntas frecuentes editables por proyecto. Si está vacío, la UI
  // muestra el FAQ genérico por defecto (mismo para todos los proyectos).
  faqItems: jsonb('faq_items')
    .$type<{ question: string; answer: string }[]>()
    .default(sql`'[]'::jsonb`),
  slug: varchar('slug', { length: 255 }),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Tabla de relación muchos-a-muchos entre proyectos guiados e instructores
export const guidedProjectInstructors = pgTable(
  'guided_project_instructors',
  {
    id: serial('id').primaryKey(),
    guidedProjectId: integer('guided_project_id')
      .references(() => guidedProjects.id, { onDelete: 'cascade' })
      .notNull(),
    instructorId: text('instructor_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (table) => [
    unique('guided_project_instructor_unique').on(
      table.guidedProjectId,
      table.instructorId
    ),
  ]
);

// Objetivos / Sesiones
export const guidedObjectives = pgTable('guided_objectives', {
  id: serial('id').primaryKey(),
  title: varchar('title', { length: 255 }).notNull(),
  description: text('description'),
  duration: integer('duration').notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  coverImageKey: text('cover_image_key'),
  coverVideoKey: text('cover_video_key'),
  resourceKey: text('resource_key'),
  resourceNames: text('resource_names'),
  guidedProjectId: integer('guided_project_id')
    .references(() => guidedProjects.id, { onDelete: 'cascade' })
    .notNull(),
  isEnabled: boolean('is_enabled').default(true).notNull(), // 👈 lo nuevo
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

// Actividades dentro de cada objetivo
export const guidedObjectiveActivities = pgTable(
  'guided_objective_activities',
  {
    id: serial('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    description: text('description'),
    typeId: integer('type_id')
      .references(() => typeActi.id)
      .notNull(),
    objectiveId: integer('objective_id')
      .references(() => guidedObjectives.id, { onDelete: 'cascade' })
      .notNull(),
    parametroId: integer('parametro_id').references(() => parametros.id),
    porcentaje: integer('porcentaje'),
    startDate: date('start_date'), // 👈 lo nuevo
    endDate: date('end_date'), // 👈 lo nuevo
    weekNumber: integer('week_number'), // 👈 lo nuevo
    fechaMaximaEntrega: timestamp('fecha_maxima_entrega'),
    revisada: boolean('revisada').default(false),
    lastUpdated: timestamp('last_updated').defaultNow().notNull(),
    instructionVideoKey: text('instruction_video_key'), // 👈 video del botón "Instrucción"
    instructionText: text('instruction_text'), // 👈 texto de instrucciones
    // System prompt que entrena al agente de IA de esta actividad. Se pega
    // manualmente o se genera con IA desde el panel de administración.
    agentSystemPrompt: text('agent_system_prompt'),
  }
);

// Objetivos (uno o varios) de cada actividad guiada
export const guidedActivityObjectives = pgTable('guided_activity_objectives', {
  id: serial('id').primaryKey(),
  activityId: integer('activity_id')
    .references(() => guidedObjectiveActivities.id, { onDelete: 'cascade' })
    .notNull(),
  description: text('description').notNull(),
  orderIndex: integer('order_index').notNull().default(0),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const guidedActivityObjectivesRelations = relations(
  guidedActivityObjectives,
  ({ one }) => ({
    activity: one(guidedObjectiveActivities, {
      fields: [guidedActivityObjectives.activityId],
      references: [guidedObjectiveActivities.id],
    }),
  })
);

// Entregas de archivos de cada actividad guiada
export const guidedActivityDeliveries = pgTable(
  'guided_activity_deliveries',
  {
    id: serial('id').primaryKey(),
    activityId: integer('activity_id')
      .references(() => guidedObjectiveActivities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    entregado: boolean('entregado').default(false).notNull(),
    aprobado: boolean('aprobado').default(false).notNull(),

    documentKey: text('document_key'), // Para documentos (PDF, Word, Excel, etc.)
    documentName: text('document_name'), // Nombre original del documento
    imageKey: text('image_key'), // Para imágenes (JPG, PNG, etc.)
    imageName: text('image_name'), // Nombre original de la imagen
    compressedFileKey: text('compressed_file_key'), // Para archivos comprimidos (RAR, ZIP, 7z, etc.)
    compressedFileName: text('compressed_file_name'), // Nombre original del archivo comprimido

    // Metadatos adicionales
    fileTypes: text('file_types'), // JSON string con los tipos de archivos subidos
    totalFiles: integer('total_files').default(0), // Contador total de archivos

    comentario: text('comentario'), // opcional: comentario del usuario
    feedback: text('feedback'), // opcional: comentario del responsable
    entregadoAt: timestamp('entregado_at').defaultNow(),
    aprobadoAt: timestamp('aprobado_at'),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (table) => [
    unique('unique_guided_activity_user').on(table.activityId, table.userId),
  ]
);

export const guidedActivityDeliveriesRelations = relations(
  guidedActivityDeliveries,
  ({ one }) => ({
    activity: one(guidedObjectiveActivities, {
      fields: [guidedActivityDeliveries.activityId],
      references: [guidedObjectiveActivities.id],
    }),
    user: one(users, {
      fields: [guidedActivityDeliveries.userId],
      references: [users.id],
    }),
  })
);

// Inscripciones
export const guidedEnrollments = pgTable(
  'guided_enrollments',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    guidedProjectId: integer('guided_project_id')
      .references(() => guidedProjects.id, { onDelete: 'cascade' })
      .notNull(),
    enrolledAt: timestamp('enrolled_at').defaultNow().notNull(),
    completed: boolean('completed').default(false),
    isPermanent: boolean('is_permanent').default(false).notNull(),
    // Rastro de la compra unitaria. `isPermanent` sola es un booleano sin
    // procedencia: no dice qué se cobró, cuándo, ni con qué referencia de
    // PayU, así que hoy una compra no se puede conciliar ni reclamar. El
    // importe se guarda aparte de `guidedProjects.individualPrice` porque ese
    // precio cambia y el cobrado no.
    purchaseReference: text('purchase_reference'),
    purchaseAmount: integer('purchase_amount'),
    purchasedAt: timestamp('purchased_at'),
  },
  (table) => [
    unique('uniq_guided_enrollment').on(table.userId, table.guidedProjectId),
  ]
);

// Progreso por objetivo
export const userObjectiveProgress = pgTable(
  'user_objective_progress',
  {
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    objectiveId: integer('objective_id')
      .references(() => guidedObjectives.id, { onDelete: 'cascade' })
      .notNull(),
    progress: real('progress').default(0).notNull(),
    lastPositionSeconds: real('last_position_seconds').default(0).notNull(),
    isCompleted: boolean('is_completed').default(false).notNull(),
    isLocked: boolean('is_locked').default(true),
    isNew: boolean('is_new').default(true).notNull(),
    lastUpdated: timestamp('last_updated').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_user_objective_progress').on(table.userId, table.objectiveId),
  ]
);

// Progreso por actividad
export const userGuidedActivityProgress = pgTable(
  'user_guided_activity_progress',
  {
    userId: text('user_id')
      .references(() => users.id)
      .notNull(),
    activityId: integer('activity_id')
      .references(() => guidedObjectiveActivities.id, { onDelete: 'cascade' })
      .notNull(),
    progress: real('progress').default(0).notNull(),
    isCompleted: boolean('is_completed').default(false).notNull(),
    revisada: boolean('revisada').default(false),
    attemptCount: integer('attempt_count').default(0),
    finalGrade: real('final_grade'),
    lastAttemptAt: timestamp('last_attempt_at'),
    lastUpdated: timestamp('last_updated').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_user_guided_activity_progress').on(
      table.userId,
      table.activityId
    ),
  ]
);

// Historial inmutable de entregas de actividades de proyectos guiados.
export const guidedActivitySubmissions = pgTable(
  'guided_activity_submissions',
  {
    id: serial('id').primaryKey(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: integer('activity_id')
      .references(() => guidedObjectiveActivities.id, { onDelete: 'cascade' })
      .notNull(),
    requestId: varchar('request_id', { length: 36 }).notNull(),
    files: jsonb('files')
      .$type<GuidedActivitySubmissionFile[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    urls: jsonb('urls')
      .$type<string[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    submittedAt: timestamp('submitted_at').defaultNow().notNull(),
  },
  (table) => [
    unique('uniq_guided_activity_submission_activity_request').on(
      table.userId,
      table.activityId,
      table.requestId
    ),
    index('guided_activity_submission_activity_idx').on(table.activityId),
    index('guided_activity_submission_user_activity_history_idx').on(
      table.userId,
      table.activityId,
      table.submittedAt,
      table.id
    ),
  ]
);

// Relaciones
export const guidedProjectsRelations = relations(
  guidedProjects,
  ({ one, many }) => ({
    creator: one(users, {
      fields: [guidedProjects.creatorId],
      references: [users.id],
      relationName: 'createdGuidedProjects',
    }),
    instructorUser: one(users, {
      fields: [guidedProjects.instructor],
      references: [users.id],
      relationName: 'guidedProjectPrimaryInstructor',
    }),
    category: one(categories, {
      fields: [guidedProjects.categoryId],
      references: [categories.id],
    }),
    modalidad: one(modalidades, {
      fields: [guidedProjects.modalidadId],
      references: [modalidades.id],
    }),
    nivel: one(nivel, {
      fields: [guidedProjects.nivelId],
      references: [nivel.id],
    }),
    typeCourse: one(typesCourses, {
      fields: [guidedProjects.typeCourseId],
      references: [typesCourses.id],
    }),
    objectives: many(guidedObjectives),
    enrollments: many(guidedEnrollments),
    instructors: many(guidedProjectInstructors),
    forums: many(forums),
  })
);

export const guidedProjectInstructorsRelations = relations(
  guidedProjectInstructors,
  ({ one }) => ({
    guidedProject: one(guidedProjects, {
      fields: [guidedProjectInstructors.guidedProjectId],
      references: [guidedProjects.id],
    }),
    instructor: one(users, {
      fields: [guidedProjectInstructors.instructorId],
      references: [users.id],
    }),
  })
);

export const guidedObjectivesRelations = relations(
  guidedObjectives,
  ({ one, many }) => ({
    guidedProject: one(guidedProjects, {
      fields: [guidedObjectives.guidedProjectId],
      references: [guidedProjects.id],
    }),
    activities: many(guidedObjectiveActivities),
    userProgress: many(userObjectiveProgress),
  })
);

export const guidedObjectiveActivitiesRelations = relations(
  guidedObjectiveActivities,
  ({ one, many }) => ({
    objective: one(guidedObjectives, {
      fields: [guidedObjectiveActivities.objectiveId],
      references: [guidedObjectives.id],
    }),
    userProgress: many(userGuidedActivityProgress),
    objectives: many(guidedActivityObjectives),
    deliveries: many(guidedActivityDeliveries),
    submissions: many(guidedActivitySubmissions),
  })
);

export const guidedEnrollmentsRelations = relations(
  guidedEnrollments,
  ({ one }) => ({
    user: one(users, {
      fields: [guidedEnrollments.userId],
      references: [users.id],
    }),
    guidedProject: one(guidedProjects, {
      fields: [guidedEnrollments.guidedProjectId],
      references: [guidedProjects.id],
    }),
  })
);

export const userObjectiveProgressRelations = relations(
  userObjectiveProgress,
  ({ one }) => ({
    user: one(users, {
      fields: [userObjectiveProgress.userId],
      references: [users.id],
    }),
    objective: one(guidedObjectives, {
      fields: [userObjectiveProgress.objectiveId],
      references: [guidedObjectives.id],
    }),
  })
);

export const userGuidedActivityProgressRelations = relations(
  userGuidedActivityProgress,
  ({ one }) => ({
    user: one(users, {
      fields: [userGuidedActivityProgress.userId],
      references: [users.id],
    }),
    activity: one(guidedObjectiveActivities, {
      fields: [userGuidedActivityProgress.activityId],
      references: [guidedObjectiveActivities.id],
    }),
  })
);

export const guidedActivitySubmissionsRelations = relations(
  guidedActivitySubmissions,
  ({ one }) => ({
    user: one(users, {
      fields: [guidedActivitySubmissions.userId],
      references: [users.id],
    }),
    activity: one(guidedObjectiveActivities, {
      fields: [guidedActivitySubmissions.activityId],
      references: [guidedObjectiveActivities.id],
    }),
  })
);

// Un foro pertenece exactamente a un curso O a un proyecto guiado
// (forums_exactly_one_owner_check en la DB) — solo uno de los dos
// campos de abajo estará resuelto según el dueño real del foro.
export const forumRelations = relations(forums, ({ one, many }) => ({
  course: one(courses, {
    fields: [forums.courseId],
    references: [courses.id],
  }),
  guidedProject: one(guidedProjects, {
    fields: [forums.guidedProjectId],
    references: [guidedProjects.id],
  }),
  creator: one(users, {
    fields: [forums.userId],
    references: [users.id],
  }),
  posts: many(posts),
}));

// ============================================================================
// GRUPOS DE ESTUDIANTES (control tipo Excel de la coordinación)
//
// Cada grupo replica una "hoja" del Excel: se arma filtrando estudiantes por
// programa + una columna/valor, se le pueden agregar estudiantes sueltos,
// asignar a un curso, generar un enlace de Teams y llevar asistencia por
// sesiones.
// ============================================================================

export const grupos = pgTable('grupos', {
  id: serial('id').primaryKey(),
  nombre: text('nombre').notNull(),
  // Nombre de la pestaña de la raíz, independiente del nombre del grupo
  // (tarjeta). Null = la pestaña muestra `nombre`.
  nombreHoja: text('nombre_hoja'),
  // Grupo padre: si está set, este registro es una "hoja" (sub-grupo) dentro
  // de otro grupo. Null = grupo de nivel superior (contenedor).
  parentId: integer('parent_id'),
  // Filtro con el que se creó (informativo y para re-aplicar).
  programa: text('programa'),
  filtroColumna: text('filtro_columna'), // 'sede' | 'horario' | ... | 'curso'
  filtroValor: text('filtro_valor'),
  // Curso al que se asignó el grupo (matricula a sus miembros).
  courseId: integer('course_id').references(() => courses.id, {
    onDelete: 'set null',
    onUpdate: 'cascade',
  }),
  // Enlace de reunión de Teams del grupo.
  teamsJoinUrl: text('teams_join_url'),
  teamsMeetingId: text('teams_meeting_id'),
  // Cabecera de la planilla de asistencia (editable por grupo/"hoja").
  espacio: text('espacio'),
  empresa: text('empresa'),
  educador: text('educador'),
  horario: text('horario'),
  curso: text('curso'),
  fechaInicio: date('fecha_inicio'),
  fechaFin: date('fecha_fin'),
  archivado: boolean('archivado').default(false).notNull(),
  // Hoja (pestaña) archivada con "Archivar y duplicar": queda de solo lectura y
  // al final de las pestañas. Distinto de `archivado`, que archiva el grupo
  // completo (la tarjeta del listado).
  hojaArchivada: boolean('hoja_archivada').default(false).notNull(),
  createdBy: text('created_by').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const grupoEstudiantes = pgTable(
  'grupo_estudiantes',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    // Campos de la planilla editables por alumno dentro del grupo/"hoja".
    modalidad: text('modalidad'),
    observaciones: text('observaciones'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uniq_grupo_estudiante').on(t.grupoId, t.userId),
    index('grupo_estudiantes_grupo_idx').on(t.grupoId),
  ]
);

export const grupoEstudiantesPendientes = pgTable(
  'grupo_estudiantes_pendientes',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    identificacionNumero: text('identificacion_numero'),
    phone: text('phone'),
    modalidad: text('modalidad'),
    observaciones: text('observaciones'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
    updatedAt: timestamp('updated_at').defaultNow().notNull(),
  },
  (t) => [index('grupo_estudiantes_pendientes_grupo_idx').on(t.grupoId)]
);

// Comentarios por estudiante (NO ligados a grupos). Cada comentario puede tener
// respuestas anidadas mediante parentId (self-reference; null = comentario raíz).
export const studentComments = pgTable(
  'student_comments',
  {
    id: serial('id').primaryKey(),
    studentId: text('student_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    authorId: text('author_id').references(() => users.id, {
      onDelete: 'set null',
    }),
    // Comentario padre (otra fila de esta misma tabla) para los hilos.
    parentId: integer('parent_id'),
    content: text('content').notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    index('student_comments_student_idx').on(t.studentId),
    index('student_comments_parent_idx').on(t.parentId),
  ]
);

// Programas de una hoja (muchos-a-muchos). `grupos.programa` (texto) queda como
// programa principal por compatibilidad con el código existente.
export const grupoProgramas = pgTable(
  'grupo_programas',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    programaId: integer('programa_id')
      .references(() => programas.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uniq_grupo_programa').on(t.grupoId, t.programaId),
    index('grupo_programas_grupo_idx').on(t.grupoId),
    index('grupo_programas_programa_idx').on(t.programaId),
  ]
);

// Hojas que justifican una matrícula estudiante-programa.
export const enrollmentProgramSources = pgTable(
  'enrollment_program_sources',
  {
    id: serial('id').primaryKey(),
    enrollmentProgramId: integer('enrollment_program_id')
      .references(() => enrollmentPrograms.id, { onDelete: 'cascade' })
      .notNull(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uniq_enrollment_program_source').on(
      t.enrollmentProgramId,
      t.grupoId
    ),
    index('enrollment_program_sources_grupo_idx').on(t.grupoId),
  ]
);

export const grupoCursos = pgTable(
  'grupo_cursos',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => courses.id, { onDelete: 'cascade' })
      .notNull(),
    // Enlace de Teams por hoja (curso).
    teamsJoinUrl: text('teams_join_url'),
    teamsMeetingId: text('teams_meeting_id'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uniq_grupo_curso').on(t.grupoId, t.courseId),
    index('grupo_cursos_grupo_idx').on(t.grupoId),
  ]
);

export const grupoSesiones = pgTable(
  'grupo_sesiones',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => grupos.id, { onDelete: 'cascade' })
      .notNull(),
    // Curso (hoja) al que pertenece la sesión. Null = sesión general del grupo.
    courseId: integer('course_id').references(() => courses.id, {
      onDelete: 'cascade',
    }),
    fecha: date('fecha').notNull(),
    titulo: text('titulo'),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [index('grupo_sesiones_grupo_idx').on(t.grupoId)]
);

export const grupoAsistencia = pgTable(
  'grupo_asistencia',
  {
    id: serial('id').primaryKey(),
    sesionId: integer('sesion_id')
      .references(() => grupoSesiones.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id')
      .references(() => users.id, { onDelete: 'cascade' })
      .notNull(),
    // excusa = falta justificada (E en la planilla).
    estado: text('estado', {
      enum: ['presente', 'ausente', 'tarde', 'excusa'],
    })
      .default('presente')
      .notNull(),
    createdAt: timestamp('created_at').defaultNow().notNull(),
  },
  (t) => [
    unique('uniq_sesion_asistencia').on(t.sesionId, t.userId),
    index('grupo_asistencia_sesion_idx').on(t.sesionId),
  ]
);

// ============================================================================
// ACADEMIAS (multi-tenant)
//
// Cada academia es una "copia" de Artiefy con su propio subdominio
// (<slug>.artiefy.com), logo y colores. Sus cuentas viven en academy_users:
// cada cuenta de Clerk pertenece a UNA academia y no se registra en `users`,
// así que Artiefy y las demás academias no la ven. SQL: scripts/academies.sql.
// ============================================================================

// 'acudiente' (2.6): SQL scripts/academy_acudiente.sql.
export const ACADEMY_ROLES = [
  'super-admin',
  'educador',
  'estudiante',
  'acudiente',
] as const;
export type AcademyRole = (typeof ACADEMY_ROLES)[number];

export const TIPOS_PROGRAMA_ACADEMIA = [
  'formacion_laboral',
  'formacion_academica',
  'curso_libre',
  'diplomado',
] as const;
export const ESTADOS_PROGRAMA_ACADEMIA = [
  'borrador',
  'activo',
  'archivado',
] as const;
export const MODALIDADES_GRUPO_ACADEMIA = [
  'presencial',
  'virtual',
  'mixta',
] as const;

export const academies = pgTable('academies', {
  id: serial('id').primaryKey(),
  // Subdominio: ponao → ponao.artiefy.com
  slug: text('slug').notNull().unique(),
  nombre: text('nombre').notNull(),
  acronimo: text('acronimo'),
  tipo: text('tipo', { enum: ['personal', 'empresa'] })
    .default('personal')
    .notNull(),
  documentoTipo: text('documento_tipo'),
  documentoNumero: text('documento_numero'),
  esArtiefy: boolean('es_artiefy').default(false).notNull(),
  // Key en S3 del logo (se sirve desde NEXT_PUBLIC_AWS_S3_URL).
  logoKey: text('logo_key'),
  colorPrimario: text('color_primario').default('#22C4D3').notNull(),
  colorFondo: text('color_fondo').default('#01142B').notNull(),
  activa: boolean('activa').default(true).notNull(),
  createdBy: text('created_by'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

export const academyUsers = pgTable(
  'academy_users',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    // Id de Clerk. Una cuenta puede estar en varias academias (y en Artiefy).
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    name: text('name'),
    role: text('role', { enum: ACADEMY_ROLES }).notNull(),
    // true: la creó la academia (aislada de Artiefy; se borra de Clerk al
    // quitarla de su última academia). false: cuenta existente vinculada.
    cuentaPropia: boolean('cuenta_propia').default(true).notNull(),
    // false: desactivada ("Desactivar" en Usuarios y Roles); no entra.
    activo: boolean('activo').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_users_email_unico').on(t.academyId, t.email),
    unique('academy_users_cuenta_unica').on(t.academyId, t.userId),
    index('academy_users_academy_idx').on(t.academyId),
    index('academy_users_user_idx').on(t.userId),
  ]
);

// Catálogos de cada academia (aparte de los de Artiefy). Todos tienen la misma
// forma; SQL: scripts/academy_courses.sql.
const catalogoAcademia = (tabla: string) =>
  pgTable(
    tabla,
    {
      id: serial('id').primaryKey(),
      academyId: integer('academy_id')
        .references(() => academies.id, { onDelete: 'cascade' })
        .notNull(),
      name: text('name').notNull(),
      description: text('description'),
      createdAt: timestamp('created_at', { withTimezone: true })
        .defaultNow()
        .notNull(),
    },
    (t) => [unique(`${tabla}_unico`).on(t.academyId, t.name)]
  );

export const academyCategorias = catalogoAcademia('academy_categorias');
export const academyModalidades = catalogoAcademia('academy_modalidades');
export const academyNiveles = catalogoAcademia('academy_niveles');
export const academyHorarios = catalogoAcademia('academy_horarios');
export const academyEspacios = catalogoAcademia('academy_espacios');
export const academyTiposCertificacion = catalogoAcademia(
  'academy_tipos_certificacion'
);

// Cursos de las academias: tabla APARTE de `courses` (Artiefy), así nunca se
// mezclan. Misma estructura (se reutilizan la pantalla y el modal de cursos de
// Artiefy) más academy_id, con los catálogos de la academia. El instructor es
// una cuenta de academy_users (id de Clerk).
export const academyCourses = pgTable(
  'academy_courses',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    title: varchar('title', { length: 255 }).notNull(),
    subtitle: varchar('subtitle', { length: 255 }),
    description: text('description'),
    coverImageKey: text('cover_image_key'),
    coverVideoCourseKey: text('cover_video_course_key'),
    categoriaId: integer('categoria_id')
      .references(() => academyCategorias.id)
      .notNull(),
    modalidadId: integer('modalidad_id')
      .references(() => academyModalidades.id)
      .notNull(),
    nivelId: integer('nivel_id')
      .references(() => academyNiveles.id)
      .notNull(),
    horarioId: integer('horario_id').references(() => academyHorarios.id, {
      onDelete: 'set null',
    }),
    espacioId: integer('espacio_id').references(() => academyEspacios.id, {
      onDelete: 'set null',
    }),
    tipoCertificacionId: integer('tipo_certificacion_id').references(
      () => academyTiposCertificacion.id,
      { onDelete: 'set null' }
    ),
    instructor: text('instructor'),
    creatorId: text('creator_id').notNull(),
    individualPrice: integer('individual_price'),
    isActive: boolean('is_active').default(true).notNull(),
    visibility: boolean('visibility').default(true).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_courses_academy_idx').on(t.academyId)]
);

// Matrículas de estudiantes en cursos de la academia (aparte de enrollments).
// SQL: scripts/academy_enrollments.sql.
export const academyEnrollments = pgTable(
  'academy_enrollments',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    // Cuenta de Clerk del estudiante (fila de academy_users de esa academia).
    userId: text('user_id').notNull(),
    completed: boolean('completed').default(false).notNull(),
    enrolledAt: timestamp('enrolled_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_enrollments_unica').on(t.courseId, t.userId),
    index('academy_enrollments_academy_user_idx').on(t.academyId, t.userId),
  ]
);

// ---------------------------------------------------------------------------
// Secciones del panel de super-admin de las academias. Tablas APARTE de las de
// Artiefy (las cuentas propias de una academia no están en `users`). Todas
// cuelgan de academies con ON DELETE CASCADE. SQL: scripts/academy_*.sql.
// ---------------------------------------------------------------------------

export const ACADEMY_TICKET_ESTADOS = [
  'abierto',
  'en proceso',
  'en revision',
  'solucionado',
  'cerrado',
] as const;
export const ACADEMY_TICKET_TIPOS = [
  'soporte',
  'bug',
  'revision',
  'otro',
] as const;

// Tickets de una academia hacia el soporte de Artiefy. La academia ve los
// suyos; el super-admin de Artiefy, los de todas. SQL: academy_tickets.sql.
export const academyTickets = pgTable(
  'academy_tickets',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    creatorId: text('creator_id').notNull(),
    email: text('email').notNull(),
    title: varchar('title', { length: 120 }).notNull(),
    description: text('description').notNull(),
    tipo: text('tipo', { enum: ACADEMY_TICKET_TIPOS })
      .default('soporte')
      .notNull(),
    estado: text('estado', { enum: ACADEMY_TICKET_ESTADOS })
      .default('abierto')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_tickets_academy_idx').on(t.academyId)]
);

export const academyTicketComments = pgTable(
  'academy_ticket_comments',
  {
    id: serial('id').primaryKey(),
    ticketId: integer('ticket_id')
      .references(() => academyTickets.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    // Quién escribe: la academia o el soporte de Artiefy.
    sender: text('sender', { enum: ['academia', 'artiefy'] }).notNull(),
    content: text('content').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_ticket_comments_ticket_idx').on(t.ticketId)]
);

// Programas: agrupan cursos de la academia. SQL: academy_programas.sql.
export const academyProgramas = pgTable(
  'academy_programas',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    // Sigue a `estado` (activo ↔ true) para lo que ya filtraba por él.
    isActive: boolean('is_active').default(true).notNull(),
    // SQL: scripts/academy_programas_grupos_detalle.sql
    nombreCertificado: text('nombre_certificado'),
    tipo: text('tipo', { enum: TIPOS_PROGRAMA_ACADEMIA })
      .default('curso_libre')
      .notNull(),
    horas: integer('horas'),
    registroEtdh: text('registro_etdh'),
    tipoCertificado: text('tipo_certificado'),
    estado: text('estado', { enum: ESTADOS_PROGRAMA_ACADEMIA })
      .default('activo')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_programas_academy_idx').on(t.academyId)]
);

export const academyProgramaCursos = pgTable(
  'academy_programa_cursos',
  {
    id: serial('id').primaryKey(),
    programaId: integer('programa_id')
      .references(() => academyProgramas.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    orden: integer('orden').default(0).notNull(),
    horas: integer('horas'),
    // Solo se toma con el curso anterior (por orden) aprobado.
    // SQL: scripts/academy_prerrequisitos_espera.sql
    requiereAnterior: boolean('requiere_anterior').default(false).notNull(),
  },
  (t) => [unique('academy_programa_cursos_unico').on(t.programaId, t.courseId)]
);

// Grupos de estudiantes (opcionalmente de un curso). SQL: academy_grupos.sql.
export const academyGrupos = pgTable(
  'academy_grupos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    nombre: text('nombre').notNull(),
    courseId: integer('course_id').references(() => academyCourses.id, {
      onDelete: 'set null',
    }),
    // SQL: scripts/academy_programas_grupos_detalle.sql
    educadorId: text('educador_id'),
    modalidad: text('modalidad', { enum: MODALIDADES_GRUPO_ACADEMIA }),
    horario: text('horario'),
    // Salón (presencial) o enlace de clase (virtual).
    lugar: text('lugar'),
    cupo: integer('cupo'),
    fechaInicio: date('fecha_inicio'),
    fechaFin: date('fecha_fin'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_grupos_academy_idx').on(t.academyId)]
);

export const academyGrupoEstudiantes = pgTable(
  'academy_grupo_estudiantes',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => academyGrupos.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
  },
  (t) => [unique('academy_grupo_estudiantes_unico').on(t.grupoId, t.userId)]
);

// Lista de espera de un grupo lleno: al liberarse un cupo entra el primero
// (por created_at) y se le avisa. SQL: academy_prerrequisitos_espera.sql.
export const academyGrupoEspera = pgTable(
  'academy_grupo_espera',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => academyGrupos.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_grupo_espera_unica').on(t.grupoId, t.userId),
    index('academy_grupo_espera_grupo_idx').on(t.grupoId, t.createdAt),
  ]
);

// Planilla de asistencia de los grupos (como la de Artiefy): fechas de clase
// y la marca de cada estudiante. SQL: scripts/academy_planilla.sql.
export const ACADEMY_ASISTENCIA = [
  'presente',
  'ausente',
  'tarde',
  'excusa',
] as const;

export const academyGrupoSesiones = pgTable(
  'academy_grupo_sesiones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    grupoId: integer('grupo_id')
      .references(() => academyGrupos.id, { onDelete: 'cascade' })
      .notNull(),
    fecha: date('fecha').notNull(),
    titulo: text('titulo'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_grupo_sesiones_grupo_idx').on(t.grupoId, t.fecha)]
);

export const academyGrupoAsistencia = pgTable(
  'academy_grupo_asistencia',
  {
    id: serial('id').primaryKey(),
    sesionId: integer('sesion_id')
      .references(() => academyGrupoSesiones.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    estado: text('estado', { enum: ACADEMY_ASISTENCIA }).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_grupo_asistencia_unica').on(t.sesionId, t.userId)]
);

// Cursos "Top" y "Destacados" de una academia (como is_top / is_featured de
// Artiefy): tabla aparte para no tocar academy_courses.
export const academyCursosDestacados = pgTable(
  'academy_cursos_destacados',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    tipo: text('tipo').notNull(), // 'top' | 'destacado'
  },
  (t) => [unique('academy_cursos_destacados_unica').on(t.courseId, t.tipo)]
);

export const ACADEMY_PAGO_ESTADOS = ['pagado', 'pendiente', 'anulado'] as const;

// Pagos registrados por la academia (cartera de sus estudiantes), en pesos.
// SQL: academy_pagos.sql.
export const academyPagos = pgTable(
  'academy_pagos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    concepto: text('concepto').notNull(),
    monto: integer('monto').notNull(),
    fecha: date('fecha').notNull(),
    metodo: text('metodo'),
    estado: text('estado', { enum: ACADEMY_PAGO_ESTADOS })
      .default('pagado')
      .notNull(),
    createdBy: text('created_by').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_pagos_academy_idx').on(t.academyId, t.userId)]
);

export const ACADEMY_PROYECTO_ESTADOS = [
  'en progreso',
  'entregado',
  'aprobado',
] as const;

// Proyectos de los estudiantes dentro de los cursos de la academia.
// SQL: academy_proyectos.sql.
export const academyProyectos = pgTable(
  'academy_proyectos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    titulo: text('titulo').notNull(),
    descripcion: text('descripcion'),
    enlace: text('enlace'),
    estado: text('estado', { enum: ACADEMY_PROYECTO_ESTADOS })
      .default('en progreso')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_proyectos_academy_idx').on(t.academyId)]
);

export const ACADEMY_INSCRIPCION_ESTADOS = [
  'nueva',
  'contactada',
  'inscrita',
  'descartada',
] as const;

// Formulario de inscripción público de la academia (<slug>.artiefy.com/
// inscripcion) y sus respuestas. SQL: academy_inscripciones.sql.
export const academyInscripciones = pgTable(
  'academy_inscripciones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    nombre: text('nombre').notNull(),
    email: text('email').notNull(),
    telefono: text('telefono'),
    documento: text('documento'),
    courseId: integer('course_id').references(() => academyCourses.id, {
      onDelete: 'set null',
    }),
    mensaje: text('mensaje'),
    estado: text('estado', { enum: ACADEMY_INSCRIPCION_ESTADOS })
      .default('nueva')
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_inscripciones_academy_idx').on(t.academyId)]
);

// Registro de actividad de la academia (cuentas, credenciales, cursos,
// configuración…). SQL: academy_logs.sql.
export const academyLogs = pgTable(
  'academy_logs',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    actorId: text('actor_id'),
    actorEmail: text('actor_email'),
    accion: text('accion').notNull(),
    detalle: text('detalle'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_logs_academy_idx').on(t.academyId, t.createdAt)]
);

// Roles secundarios de la academia (etiquetas con permisos) y a qué cuentas
// se asignan. SQL: academy_roles_secundarios.sql.
export const academyRolesSecundarios = pgTable(
  'academy_roles_secundarios',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    nombre: text('nombre').notNull(),
    permisos: text('permisos')
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_roles_secundarios_unico').on(t.academyId, t.nombre)]
);

export const academyUsuarioRoles = pgTable(
  'academy_usuario_roles',
  {
    id: serial('id').primaryKey(),
    rolId: integer('rol_id')
      .references(() => academyRolesSecundarios.id, { onDelete: 'cascade' })
      .notNull(),
    academyUserId: integer('academy_user_id')
      .references(() => academyUsers.id, { onDelete: 'cascade' })
      .notNull(),
  },
  (t) => [unique('academy_usuario_roles_unico').on(t.rolId, t.academyUserId)]
);

// Contenido de los cursos de la academia: lecciones, clases (sesiones en
// vivo o presenciales) y actividades de cada lección.
// SQL: scripts/academy_contenido.sql (o academy_seed_completo.sql).
export const academyLessons = pgTable(
  'academy_lessons',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    orden: integer('orden').default(1).notNull(),
    videoUrl: text('video_url'),
    duracionMin: integer('duracion_min'),
    // Como las lecciones de Artiefy (modal "Crear clase"): portada y video en
    // S3 ('none' = la clase no lleva video) y recursos (archivos, imágenes y
    // enlaces) separados por comas. SQL: academy_cursos_detalle.sql.
    coverImageKey: text('cover_image_key'),
    coverVideoKey: text('cover_video_key'),
    resourceKey: text('resource_key'),
    resourceNames: text('resource_names'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_lessons_course_idx').on(t.courseId, t.orden)]
);

export const academyClases = pgTable(
  'academy_clases',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: integer('lesson_id').references(() => academyLessons.id, {
      onDelete: 'set null',
    }),
    titulo: text('titulo').notNull(),
    inicio: timestamp('inicio', { withTimezone: true }).notNull(),
    fin: timestamp('fin', { withTimezone: true }).notNull(),
    enlace: text('enlace'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_clases_course_idx').on(t.courseId, t.inicio)]
);

export const ACADEMY_ACTIVIDAD_TIPOS = ['tarea', 'quiz', 'proyecto'] as const;

export const academyActivities = pgTable(
  'academy_activities',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: integer('lesson_id')
      .references(() => academyLessons.id, { onDelete: 'cascade' })
      .notNull(),
    title: text('title').notNull(),
    description: text('description'),
    tipo: text('tipo', { enum: ACADEMY_ACTIVIDAD_TIPOS })
      .default('tarea')
      .notNull(),
    fechaLimite: timestamp('fecha_limite', { withTimezone: true }),
    puntaje: integer('puntaje').default(100).notNull(),
    // Como las actividades de Artiefy: calificable (tiene parámetro de
    // evaluación), el parámetro y su peso dentro de él (se reparte igual
    // entre las actividades del parámetro) y la fecha de inicio.
    // SQL: academy_cursos_detalle.sql.
    calificable: boolean('calificable').default(true).notNull(),
    parametroId: integer('parametro_id'),
    porcentaje: real('porcentaje'),
    fechaInicio: timestamp('fecha_inicio', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_activities_lesson_idx').on(t.lessonId)]
);

// Notas de los estudiantes en las actividades (puntos sobre el puntaje de la
// actividad). SQL: scripts/academy_seed_completo.sql.
export const academyActivityGrades = pgTable(
  'academy_activity_grades',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: integer('activity_id')
      .references(() => academyActivities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    nota: real('nota').notNull(),
    comentario: text('comentario'),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_activity_grades_unica').on(t.activityId, t.userId),
    index('academy_activity_grades_user_idx').on(t.academyId, t.userId),
  ]
);

// Aula del estudiante (como en Artiefy): progreso por clase y entregas de
// actividades. SQL: scripts/academy_aula.sql.
export const academyLessonProgress = pgTable(
  'academy_lesson_progress',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: integer('lesson_id')
      .references(() => academyLessons.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    // 0..100 (lo visto del video o 100 al marcarla como completada).
    progreso: integer('progreso').default(0).notNull(),
    completada: boolean('completada').default(false).notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_lesson_progress_unica').on(t.lessonId, t.userId),
    index('academy_lesson_progress_user_idx').on(t.academyId, t.userId),
  ]
);

export const academyActivitySubmissions = pgTable(
  'academy_activity_submissions',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    activityId: integer('activity_id')
      .references(() => academyActivities.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    texto: text('texto'),
    enlace: text('enlace'),
    archivoKey: text('archivo_key'),
    archivoNombre: text('archivo_nombre'),
    entregadaAt: timestamp('entregada_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_activity_submissions_unica').on(t.activityId, t.userId),
    index('academy_activity_submissions_user_idx').on(t.academyId, t.userId),
  ]
);

// Comentarios por clase y opiniones del curso (como LessonComments y
// CourseComments de Artiefy). SQL: scripts/academy_comentarios_aula.sql.
export const academyLessonComments = pgTable(
  'academy_lesson_comments',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    lessonId: integer('lesson_id')
      .references(() => academyLessons.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    // Respuesta a otro comentario (un nivel).
    parentId: integer('parent_id'),
    contenido: text('contenido').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_lesson_comments_lesson_idx').on(t.lessonId)]
);

// Foro de cada curso (como el foro de curso de Artiefy): temas y
// respuestas. SQL: scripts/academy_foro.sql.
export const academyCourseForum = pgTable(
  'academy_course_forum',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    // null: tema; con valor: respuesta a ese tema.
    parentId: integer('parent_id'),
    titulo: text('titulo'),
    contenido: text('contenido').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_course_forum_course_idx').on(t.courseId)]
);

export const academyCourseReviews = pgTable(
  'academy_course_reviews',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    estrellas: integer('estrellas').notNull(),
    contenido: text('contenido'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_course_reviews_unica').on(t.courseId, t.userId)]
);

// Instructores adicionales de un curso de la academia (el principal sigue en
// academy_courses.instructor), como course_instructors de Artiefy.
// SQL: scripts/academy_cursos_detalle.sql.
export const academyCourseInstructors = pgTable(
  'academy_course_instructors',
  {
    id: serial('id').primaryKey(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
  },
  (t) => [unique('academy_course_instructors_unico').on(t.courseId, t.userId)]
);

// Parámetros de evaluación de un curso (nombre, porcentaje y número de
// actividades), como parametros de Artiefy. SQL: academy_cursos_detalle.sql.
export const academyParametros = pgTable(
  'academy_parametros',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    name: text('name').notNull(),
    description: text('description').default('').notNull(),
    porcentaje: integer('porcentaje').notNull(),
    numberOfActivities: integer('number_of_activities').default(1).notNull(),
  },
  (t) => [index('academy_parametros_course_idx').on(t.courseId)]
);

// Datos de cada estudiante de una academia (como "Gestión de Builders" de
// Artiefy): teléfono, documento, estado de inscripción, cartera, origen, sede,
// horario… y los de las columnas que agregue la academia. Clave → valor.
// SQL: scripts/academy_gestion_estudiantes.sql.
export const academyEstudianteDatos = pgTable(
  'academy_estudiante_datos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    datos: jsonb('datos')
      .$type<Record<string, string>>()
      .default(sql`'{}'::jsonb`)
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_estudiante_datos_unico').on(t.academyId, t.userId)]
);

// Columnas propias de la tabla de estudiantes ("Agregar columna").
export const academyColumnas = pgTable(
  'academy_columnas',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    clave: text('clave').notNull(),
    etiqueta: text('etiqueta').notNull(),
    // Vacío: texto libre. Con valores: lista para elegir.
    opciones: text('opciones')
      .array()
      .default(sql`'{}'::text[]`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_columnas_unica').on(t.academyId, t.clave)]
);

// Comentarios sobre un estudiante ("Comentarios" en Gestión de Estudiantes).
export const academyComentarios = pgTable(
  'academy_comentarios',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    autorId: text('autor_id').notNull(),
    autor: text('autor').notNull(),
    texto: text('texto').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_comentarios_usuario_idx').on(t.academyId, t.userId)]
);

// Correo propio de una academia ("Conectar correo" en Configuraciones): desde
// él salen todos sus correos (credenciales, avisos, "Enviar correo"). La
// contraseña va cifrada (AES-256-GCM con ACADEMY_MAIL_SECRET).
// SQL: scripts/academy_correo.sql.
export const academyCorreo = pgTable('academy_correo', {
  id: serial('id').primaryKey(),
  academyId: integer('academy_id')
    .references(() => academies.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  proveedor: text('proveedor').notNull(),
  host: text('host').notNull(),
  puerto: integer('puerto').notNull(),
  seguro: boolean('seguro').default(true).notNull(),
  usuario: text('usuario').notNull(),
  claveCifrada: text('clave_cifrada').notNull(),
  remitenteNombre: text('remitente_nombre'),
  verificadoAt: timestamp('verificado_at', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Ajustes de una academia (Configuraciones): favicon y formulario de
// inscripción (logos de "Organiza", fechas de inicio y comerciales). Las
// sedes y horarios del formulario salen de sus catálogos (espacios y
// horarios). SQL: scripts/academy_ajustes.sql.
// Configuración institucional de una academia (1.6). SQL:
// scripts/academy_configuracion.sql. Sin fila, valores por defecto.
export const academyConfiguracion = pgTable('academy_configuracion', {
  academyId: integer('academy_id')
    .primaryKey()
    .references(() => academies.id, { onDelete: 'cascade' }),
  notaMinima: real('nota_minima').default(3).notNull(),
  notaMaxima: real('nota_maxima').default(5).notNull(),
  moraRestringidoDesde: integer('mora_restringido_desde').default(5).notNull(),
  moraSuspendidoDesde: integer('mora_suspendido_desde').default(30).notNull(),
  periodos: jsonb('periodos')
    .$type<{ nombre: string; inicio: string; fin: string }[]>()
    .default(sql`'[]'::jsonb`)
    .notNull(),
  politicaDatos: text('politica_datos'),
  politicaVersion: text('politica_version').default('1').notNull(),
  textosLegales: text('textos_legales'),
  contactoEmail: text('contacto_email'),
  contactoTelefono: text('contacto_telefono'),
  contactoDireccion: text('contacto_direccion'),
  recordatoriosActivos: boolean('recordatorios_activos')
    .default(false)
    .notNull(),
  // Asistencia mínima (%) y alertas por correo al bajar de ella (3.6).
  asistenciaMinima: integer('asistencia_minima').default(80).notNull(),
  alertasAsistencia: boolean('alertas_asistencia').default(false).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedBy: text('updated_by'),
});

// Canal WhatsApp de los recordatorios de cobro (5.3): plantilla aprobada en
// Meta que usa la academia (fuera de la ventana de 24 h Meta exige plantilla).
export const academyRecordatoriosWhatsapp = pgTable(
  'academy_recordatorios_whatsapp',
  {
    academyId: integer('academy_id')
      .primaryKey()
      .references(() => academies.id, { onDelete: 'cascade' }),
    activo: boolean('activo').default(false).notNull(),
    plantilla: text('plantilla').notNull(),
    idioma: text('idioma').default('es').notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedBy: text('updated_by'),
  }
);

// Recordatorios de cobro enviados (5.3): uno por cuota, hito y canal.
export const academyRecordatorios = pgTable(
  'academy_recordatorios',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    concepto: text('concepto').notNull(),
    hito: integer('hito').notNull(),
    canal: text('canal').default('correo').notNull(),
    destino: text('destino'),
    estado: text('estado', { enum: ['enviado', 'fallido'] }).notNull(),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_recordatorios_unico').on(
      t.academyId,
      t.userId,
      t.concepto,
      t.hito,
      t.canal
    ),
    index('academy_recordatorios_usuario_idx').on(t.academyId, t.userId),
  ]
);

// Autorizaciones de tratamiento de datos (2.5 / 7.2): fecha, versión de la
// política y quién la otorgó (el estudiante o su acudiente).
export const academyAutorizaciones = pgTable(
  'academy_autorizaciones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    version: text('version').notNull(),
    otorgadaPor: text('otorgada_por', {
      enum: ['estudiante', 'acudiente'],
    }).notNull(),
    nombreOtorgante: text('nombre_otorgante').notNull(),
    documentoOtorgante: text('documento_otorgante'),
    ip: text('ip'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_autorizaciones_usuario_idx').on(
      t.academyId,
      t.userId,
      t.createdAt
    ),
  ]
);

// PayU propio de cada academia (6.1). La API key va cifrada.
// SQL: scripts/academy_payu.sql.
export const academyPayu = pgTable('academy_payu', {
  academyId: integer('academy_id')
    .primaryKey()
    .references(() => academies.id, { onDelete: 'cascade' }),
  merchantId: text('merchant_id').notNull(),
  accountId: text('account_id').notNull(),
  apiKeyCifrada: text('api_key_cifrada').notNull(),
  modo: text('modo', { enum: ['sandbox', 'produccion'] })
    .default('sandbox')
    .notNull(),
  activo: boolean('activo').default(true).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedBy: text('updated_by'),
});

// Intentos de pago en línea con PayU (6.2, 6.4).
export const academyTransaccionesPayu = pgTable(
  'academy_transacciones_payu',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    referencia: text('referencia').notNull().unique(),
    concepto: text('concepto').notNull(),
    monto: integer('monto').notNull(),
    estado: text('estado', {
      enum: ['pendiente', 'aprobado', 'rechazado', 'reversado'],
    })
      .default('pendiente')
      .notNull(),
    metodo: text('metodo'),
    payuTransaccion: text('payu_transaccion'),
    pagoId: integer('pago_id').references(() => academyPagos.id, {
      onDelete: 'set null',
    }),
    detalle: text('detalle'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_transacciones_payu_idx').on(
      t.academyId,
      t.estado,
      t.createdAt
    ),
  ]
);

// Catálogo de conceptos de cobro (4.1). SQL: academy_conceptos_cobro.sql.
export const ACADEMY_CONCEPTO_TIPOS = [
  'inscripcion',
  'matricula',
  'mensualidad',
  'materiales',
  'certificado',
  'recargo',
] as const;

export const academyConceptosCobro = pgTable(
  'academy_conceptos_cobro',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    tipo: text('tipo', { enum: ACADEMY_CONCEPTO_TIPOS }).notNull(),
    nombre: text('nombre').notNull(),
    programaId: integer('programa_id').references(() => academyProgramas.id, {
      onDelete: 'cascade',
    }),
    periodo: text('periodo'),
    valor: integer('valor').notNull(),
    iva: text('iva', { enum: ['excluido', 'exento', 'gravado'] })
      .default('excluido')
      .notNull(),
    ivaPorcentaje: integer('iva_porcentaje').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_conceptos_cobro_idx').on(
      t.academyId,
      t.programaId,
      t.periodo
    ),
  ]
);

// Plantillas de plan de pago (4.2). SQL: scripts/academy_planes_pago.sql.
export const academyPlanesPago = pgTable(
  'academy_planes_pago',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    nombre: text('nombre').notNull(),
    tipo: text('tipo', { enum: ['contado', 'cuotas'] }).notNull(),
    numeroCuotas: integer('numero_cuotas').default(1).notNull(),
    cuotaInicial: integer('cuota_inicial').default(0).notNull(),
    periodicidad: text('periodicidad', { enum: ['mensual', 'quincenal'] })
      .default('mensual')
      .notNull(),
    diaVencimiento: integer('dia_vencimiento'),
    descuentoContado: integer('descuento_contado').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_planes_pago_nombre').on(t.academyId, t.nombre)]
);

// Modo soporte de Artiefy (2.3). SQL: scripts/academy_soporte.sql.
export const academySoporteSesiones = pgTable(
  'academy_soporte_sesiones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    email: text('email').notNull(),
    motivo: text('motivo').notNull(),
    inicio: timestamp('inicio', { withTimezone: true }).defaultNow().notNull(),
    expira: timestamp('expira', { withTimezone: true }).notNull(),
    fin: timestamp('fin', { withTimezone: true }),
  },
  (t) => [
    index('academy_soporte_sesiones_idx').on(t.academyId, t.userId, t.expira),
  ]
);

// Anuncios de la academia (8.4) y su historial de envíos.
// SQL: scripts/academy_anuncios_suscripcion.sql.
export const academyAnuncios = pgTable(
  'academy_anuncios',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    destinoTipo: text('destino_tipo', {
      enum: ['todos', 'grupo', 'programa'],
    }).notNull(),
    destinoId: integer('destino_id'),
    destinoNombre: text('destino_nombre').notNull(),
    asunto: text('asunto').notNull(),
    mensaje: text('mensaje').notNull(),
    incluirAcudientes: boolean('incluir_acudientes').default(false).notNull(),
    total: integer('total').default(0).notNull(),
    entregados: integer('entregados').default(0).notNull(),
    fallidos: integer('fallidos').default(0).notNull(),
    creadoPor: text('creado_por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_anuncios_academia_idx').on(t.academyId, t.createdAt)]
);

export const academyAnuncioEnvios = pgTable(
  'academy_anuncio_envios',
  {
    id: serial('id').primaryKey(),
    anuncioId: integer('anuncio_id')
      .references(() => academyAnuncios.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    tipo: text('tipo', { enum: ['estudiante', 'acudiente'] }).notNull(),
    estado: text('estado', { enum: ['entregado', 'fallido'] }).notNull(),
    error: text('error'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_anuncio_envios_anuncio_idx').on(t.anuncioId)]
);

// Suscripción de la academia con Artiefy (5.9). Sin fila: al día.
export const ACADEMY_SUSCRIPCION_ESTADOS = [
  'al_dia',
  'mora',
  'suspendida',
] as const;

export const academySuscripcion = pgTable('academy_suscripcion', {
  academyId: integer('academy_id')
    .primaryKey()
    .references(() => academies.id, { onDelete: 'cascade' }),
  estado: text('estado', { enum: ACADEMY_SUSCRIPCION_ESTADOS })
    .default('al_dia')
    .notNull(),
  nota: text('nota'),
  updatedBy: text('updated_by'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Solicitudes de certificado (7.1): con deuda se avisa a Finanzas y se
// ofrece acuerdo; la decisión queda registrada.
// SQL: scripts/academy_certificados_horarios.sql.
export const academySolicitudesCertificado = pgTable(
  'academy_solicitudes_certificado',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    tipo: text('tipo').notNull(),
    comentario: text('comentario'),
    conDeuda: boolean('con_deuda').default(false).notNull(),
    vencido: integer('vencido').default(0).notNull(),
    quiereAcuerdo: boolean('quiere_acuerdo').default(false).notNull(),
    fechaLimite: date('fecha_limite').notNull(),
    estado: text('estado', { enum: ['pendiente', 'aprobada', 'negada'] })
      .default('pendiente')
      .notNull(),
    decisionNota: text('decision_nota'),
    decididoPor: text('decidido_por'),
    decididoAt: timestamp('decidido_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_solicitudes_certificado_idx').on(
      t.academyId,
      t.estado,
      t.createdAt
    ),
  ]
);

// Horario de clase de cada grupo (3.5): día y horas, para el calendario y el
// control de choques. SQL: scripts/academy_certificados_horarios.sql.
export const academyGrupoHorarios = pgTable(
  'academy_grupo_horarios',
  {
    id: serial('id').primaryKey(),
    grupoId: integer('grupo_id')
      .references(() => academyGrupos.id, { onDelete: 'cascade' })
      .notNull(),
    // 1 = lunes … 7 = domingo
    dia: smallint('dia').notNull(),
    horaInicio: text('hora_inicio').notNull(),
    horaFin: text('hora_fin').notNull(),
  },
  (t) => [index('academy_grupo_horarios_grupo_idx').on(t.grupoId)]
);

// Recibos de pago (6.5): uno por pago, con consecutivo por academia.
// SQL: scripts/academy_recibos_caja.sql.
// Cola de facturación electrónica (6.6): una factura por pago aprobado, con
// base, IVA y tratamiento según su concepto de cobro. SQL:
// scripts/academy_facturas.sql.
export const academyFacturas = pgTable(
  'academy_facturas',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    pagoId: integer('pago_id')
      .references(() => academyPagos.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    userId: text('user_id').notNull(),
    concepto: text('concepto').notNull(),
    tratamientoIva: text('tratamiento_iva', {
      enum: ['excluido', 'exento', 'gravado'],
    })
      .default('excluido')
      .notNull(),
    ivaPorcentaje: integer('iva_porcentaje').default(0).notNull(),
    base: integer('base').notNull(),
    iva: integer('iva').default(0).notNull(),
    total: integer('total').notNull(),
    estado: text('estado', { enum: ['pendiente', 'emitida', 'error'] })
      .default('pendiente')
      .notNull(),
    numero: text('numero'),
    error: text('error'),
    actualizadoPor: text('actualizado_por'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_facturas_academy_idx').on(
      t.academyId,
      t.estado,
      t.createdAt
    ),
  ]
);

export const academyRecibos = pgTable(
  'academy_recibos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    consecutivo: integer('consecutivo').notNull(),
    pagoId: integer('pago_id')
      .references(() => academyPagos.id, { onDelete: 'cascade' })
      .notNull()
      .unique(),
    userId: text('user_id').notNull(),
    concepto: text('concepto').notNull(),
    monto: integer('monto').notNull(),
    fecha: date('fecha').notNull(),
    metodo: text('metodo'),
    saldoRestante: integer('saldo_restante').notNull(),
    enviadoA: text('enviado_a'),
    enviadoAt: timestamp('enviado_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    unique('academy_recibos_consecutivo').on(t.academyId, t.consecutivo),
    index('academy_recibos_fecha_idx').on(t.academyId, t.fecha),
  ]
);

// Cierre de caja diario (6.7).
export const academyCierresCaja = pgTable(
  'academy_cierres_caja',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    fecha: date('fecha').notNull(),
    total: integer('total').notNull(),
    porMetodo: jsonb('por_metodo').$type<Record<string, number>>().notNull(),
    pagos: integer('pagos').notNull(),
    recibosTotal: integer('recibos_total').notNull(),
    cerradoPor: text('cerrado_por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_cierres_caja_dia').on(t.academyId, t.fecha)]
);

// Seguridad de acceso de una academia (2.7). Sin fila, no se exige nada.
// SQL: scripts/academy_seguridad_invitaciones.sql.
export const academySeguridad = pgTable('academy_seguridad', {
  academyId: integer('academy_id')
    .primaryKey()
    .references(() => academies.id, { onDelete: 'cascade' }),
  exigirSegundoFactor: boolean('exigir_segundo_factor')
    .default(false)
    .notNull(),
  inactividadMinutos: integer('inactividad_minutos').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedBy: text('updated_by'),
});

// Invitaciones por correo con enlace de un solo uso (2.4).
export const academyInvitaciones = pgTable(
  'academy_invitaciones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    email: text('email').notNull(),
    nombre: text('nombre').notNull(),
    rol: text('rol').notNull(),
    tokenHash: text('token_hash').notNull().unique(),
    expiraAt: timestamp('expira_at', { withTimezone: true }).notNull(),
    usadaAt: timestamp('usada_at', { withTimezone: true }),
    creadoPor: text('creado_por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_invitaciones_academia_idx').on(t.academyId, t.createdAt),
  ]
);

// Contrato entre Artiefy y la academia (7.4): términos de servicio y
// acuerdo de tratamiento de datos. SQL: academy_contrato_solicitudes.sql.
export const academyContratos = pgTable(
  'academy_contratos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    version: text('version').notNull(),
    terminos: text('terminos').notNull(),
    aceptadoPor: text('aceptado_por').notNull(),
    nombre: text('nombre').notNull(),
    documento: text('documento'),
    cargo: text('cargo'),
    ip: text('ip'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_contratos_academia_idx').on(t.academyId, t.createdAt)]
);

// Consultas y reclamos de los titulares de datos (7.3).
export const ACADEMY_SOLICITUD_TIPOS = [
  'consulta',
  'reclamo',
  'actualizacion',
  'supresion',
] as const;

export const academySolicitudesDatos = pgTable(
  'academy_solicitudes_datos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    tipo: text('tipo', { enum: ACADEMY_SOLICITUD_TIPOS }).notNull(),
    nombre: text('nombre').notNull(),
    documento: text('documento').notNull(),
    email: text('email').notNull(),
    descripcion: text('descripcion').notNull(),
    fechaLimite: date('fecha_limite').notNull(),
    estado: text('estado', { enum: ['abierta', 'respondida'] })
      .default('abierta')
      .notNull(),
    respuesta: text('respuesta'),
    respondidaPor: text('respondida_por'),
    respondidaAt: timestamp('respondida_at', { withTimezone: true }),
    alertaEnviada: boolean('alerta_enviada').default(false).notNull(),
    ip: text('ip'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_solicitudes_datos_academia_idx').on(
      t.academyId,
      t.estado,
      t.fechaLimite
    ),
  ]
);

// Recálculo diario de la mora (5.2): último estado de cada estudiante y el
// registro de cada día. SQL: scripts/academy_auditoria_mora.sql.
export const academyMoraEstado = pgTable(
  'academy_mora_estado',
  {
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    estado: text('estado').notNull(),
    desde: timestamp('desde', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [primaryKey({ columns: [t.academyId, t.userId] })]
);

export interface CambioMora {
  userId: string;
  nombre: string;
  de: string;
  a: string;
}

export const academyMoraCorridas = pgTable(
  'academy_mora_corridas',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    fecha: date('fecha').notNull(),
    revisados: integer('revisados').notNull(),
    cambios: integer('cambios').notNull(),
    detalle: jsonb('detalle')
      .$type<CambioMora[]>()
      .default(sql`'[]'::jsonb`)
      .notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [unique('academy_mora_corridas_dia').on(t.academyId, t.fecha)]
);

// Cierre de notas de un curso por periodo (3.7). SQL:
// scripts/academy_notas_acuerdos.sql.
export const academyCierresNotas = pgTable(
  'academy_cierres_notas',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id')
      .references(() => academyCourses.id, { onDelete: 'cascade' })
      .notNull(),
    periodo: text('periodo'),
    cerradoPor: text('cerrado_por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    reabiertoPor: text('reabierto_por'),
    reabiertoAt: timestamp('reabierto_at', { withTimezone: true }),
    motivoReapertura: text('motivo_reapertura'),
  },
  (t) => [index('academy_cierres_notas_curso_idx').on(t.courseId, t.createdAt)]
);

// Auditoría de las notas cambiadas después del cierre (3.7).
export const academyNotasCambios = pgTable(
  'academy_notas_cambios',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    courseId: integer('course_id').notNull(),
    activityId: integer('activity_id').notNull(),
    userId: text('user_id').notNull(),
    notaAnterior: real('nota_anterior'),
    notaNueva: real('nota_nueva'),
    motivo: text('motivo').notNull(),
    por: text('por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_notas_cambios_curso_idx').on(
      t.academyId,
      t.courseId,
      t.createdAt
    ),
  ]
);

// Acuerdos de pago (4.8): el saldo vencido se reestructura en cuotas nuevas
// que el estudiante acepta en línea. SQL: academy_notas_acuerdos.sql.
export interface CuotaAcuerdo {
  concepto: string;
  fecha: string;
  valor: number;
}

export const academyAcuerdosPago = pgTable(
  'academy_acuerdos_pago',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    originales: jsonb('originales').$type<string[]>().notNull(),
    cuotas: jsonb('cuotas').$type<CuotaAcuerdo[]>().notNull(),
    saldo: integer('saldo').notNull(),
    estado: text('estado', { enum: ['propuesto', 'aceptado', 'anulado'] })
      .default('propuesto')
      .notNull(),
    creadoPor: text('creado_por').notNull(),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
    aceptadoAt: timestamp('aceptado_at', { withTimezone: true }),
    aceptadoNombre: text('aceptado_nombre'),
    aceptadoIp: text('aceptado_ip'),
    anuladoPor: text('anulado_por'),
    anuladoAt: timestamp('anulado_at', { withTimezone: true }),
  },
  (t) => [
    index('academy_acuerdos_pago_user_idx').on(
      t.academyId,
      t.userId,
      t.createdAt
    ),
  ]
);

// Tasa de usura vigente (efectiva anual, %) que el super-admin de Artiefy
// carga cada mes: tope del interés de mora de las academias (4.7).
// SQL: scripts/academy_cobro.sql.
export const academyTasaUsura = pgTable('academy_tasa_usura', {
  id: serial('id').primaryKey(),
  vigenteDesde: date('vigente_desde').notNull().unique(),
  tasaEa: real('tasa_ea').notNull(),
  creadoPor: text('creado_por'),
  createdAt: timestamp('created_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Cobros de una academia: recargo por mora (4.7) y devolución por retiro
// (4.9). SQL: scripts/academy_cobro.sql. Sin fila, sin recargo ni devolución.
export const ACADEMY_RECARGO_TIPOS = ['ninguno', 'fijo', 'interes'] as const;

export const academyCobro = pgTable('academy_cobro', {
  academyId: integer('academy_id')
    .primaryKey()
    .references(() => academies.id, { onDelete: 'cascade' }),
  recargoTipo: text('recargo_tipo', { enum: ACADEMY_RECARGO_TIPOS })
    .default('ninguno')
    .notNull(),
  recargoValor: integer('recargo_valor').default(0).notNull(),
  interesMoraEa: real('interes_mora_ea').default(0).notNull(),
  devolucionPorcentaje: integer('devolucion_porcentaje').default(0).notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
  updatedBy: text('updated_by'),
});

// Descuentos y becas (4.4): pendientes hasta que Finanzas los apruebe; solo
// los aprobados bajan el valor del plan. SQL: scripts/academy_descuentos.sql.
export const ACADEMY_DESCUENTO_ESTADOS = [
  'pendiente',
  'aprobado',
  'rechazado',
  'anulado',
] as const;
export const ACADEMY_DESCUENTO_ALCANCES = [
  'estudiante',
  'convenio',
  'familiar',
] as const;

export const academyDescuentos = pgTable(
  'academy_descuentos',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    alcance: text('alcance', { enum: ACADEMY_DESCUENTO_ALCANCES })
      .default('estudiante')
      .notNull(),
    referencia: text('referencia'),
    tipo: text('tipo', { enum: ['porcentaje', 'valor'] }).notNull(),
    valor: integer('valor').notNull(),
    motivo: text('motivo').notNull(),
    estado: text('estado', { enum: ACADEMY_DESCUENTO_ESTADOS })
      .default('pendiente')
      .notNull(),
    creadoPor: text('creado_por').notNull(),
    revisadoPor: text('revisado_por'),
    revisadoAt: timestamp('revisado_at', { withTimezone: true }),
    notaRevision: text('nota_revision'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_descuentos_user_idx').on(t.academyId, t.userId)]
);

// Aceptación en línea del plan de pago (4.3): quién, cuándo, IP, versión y
// texto de los términos y el cronograma aceptado. SQL:
// scripts/academy_plan_aceptaciones.sql.
export interface CuotaAceptada {
  concepto: string;
  fecha: string;
  valor: number;
}

export const academyPlanAceptaciones = pgTable(
  'academy_plan_aceptaciones',
  {
    id: serial('id').primaryKey(),
    academyId: integer('academy_id')
      .references(() => academies.id, { onDelete: 'cascade' })
      .notNull(),
    userId: text('user_id').notNull(),
    aceptadoPor: text('aceptado_por', {
      enum: ['estudiante', 'acudiente'],
    }).notNull(),
    nombre: text('nombre').notNull(),
    documento: text('documento'),
    version: text('version').notNull(),
    terminos: text('terminos').notNull(),
    cronograma: jsonb('cronograma').$type<CuotaAceptada[]>().notNull(),
    valorTotal: integer('valor_total').notNull(),
    ip: text('ip'),
    userAgent: text('user_agent'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [
    index('academy_plan_aceptaciones_user_idx').on(
      t.academyId,
      t.userId,
      t.createdAt
    ),
  ]
);

export const academyAjustes = pgTable('academy_ajustes', {
  id: serial('id').primaryKey(),
  academyId: integer('academy_id')
    .references(() => academies.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  faviconKey: text('favicon_key'),
  // Isotipo (ícono sin texto). SQL: scripts/academy_isotipo.sql
  isotipoKey: text('isotipo_key'),
  formularioLogos: text('formulario_logos')
    .array()
    .default(sql`'{}'::text[]`)
    .notNull(),
  formularioFechas: text('formulario_fechas')
    .array()
    .default(sql`'{}'::text[]`)
    .notNull(),
  formularioComerciales: text('formulario_comerciales')
    .array()
    .default(sql`'{}'::text[]`)
    .notNull(),
  // Correo de la academia: nombre del remitente y "Responder a" (los
  // correos salen desde Artiefy, sin contraseña).
  remitenteNombre: text('remitente_nombre'),
  correoRespuesta: text('correo_respuesta'),
  updatedAt: timestamp('updated_at', { withTimezone: true })
    .defaultNow()
    .notNull(),
});

// Comprobante y verificación de cada pago de una academia ("Historial de
// Transacciones"). Aparte de academy_pagos para no tocar sus consultas.
// SQL: scripts/academy_finanzas_verificacion.sql.
export const academyPagoVerificacion = pgTable('academy_pago_verificacion', {
  id: serial('id').primaryKey(),
  pagoId: integer('pago_id')
    .references(() => academyPagos.id, { onDelete: 'cascade' })
    .notNull()
    .unique(),
  comprobanteKey: text('comprobante_key'),
  comprobanteNombre: text('comprobante_nombre'),
  comprobanteSubidoAt: timestamp('comprobante_subido_at', {
    withTimezone: true,
  }),
  verificado: boolean('verificado').default(false).notNull(),
  verificadoAt: timestamp('verificado_at', { withTimezone: true }),
  verificadoPor: text('verificado_por'),
});

// Historial de verificaciones de un pago (quién, cuándo, notas, archivo).
export const academyPagoHistorial = pgTable(
  'academy_pago_historial',
  {
    id: serial('id').primaryKey(),
    pagoId: integer('pago_id')
      .references(() => academyPagos.id, { onDelete: 'cascade' })
      .notNull(),
    verificado: boolean('verificado').notNull(),
    por: text('por'),
    notas: text('notas'),
    archivoKey: text('archivo_key'),
    archivoNombre: text('archivo_nombre'),
    createdAt: timestamp('created_at', { withTimezone: true })
      .defaultNow()
      .notNull(),
  },
  (t) => [index('academy_pago_historial_pago_idx').on(t.pagoId)]
);
