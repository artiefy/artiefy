-- Academias: configuración institucional (1.6), registro de recordatorios de
-- cobro (5.3) y autorizaciones de tratamiento de datos (2.5 / 7.2).
--
-- Solo CREA tablas nuevas; no toca datos existentes. Mientras no se ejecute,
-- la app usa los valores por defecto (nota mínima 3,0; mora 5/30 días;
-- recordatorios apagados) y las secciones nuevas avisan que falta el SQL.
--
-- Reversible con:
--   DROP TABLE academy_autorizaciones;
--   DROP TABLE academy_recordatorios;
--   DROP TABLE academy_configuracion;

BEGIN;

CREATE TABLE IF NOT EXISTS academy_configuracion (
  academy_id             integer     PRIMARY KEY
                                     REFERENCES academies(id) ON DELETE CASCADE,
  nota_minima            real        NOT NULL DEFAULT 3.0,
  nota_maxima            real        NOT NULL DEFAULT 5.0,
  -- Días de atraso de la cuota más antigua para cada estado de mora.
  mora_restringido_desde integer     NOT NULL DEFAULT 5,
  mora_suspendido_desde  integer     NOT NULL DEFAULT 30,
  -- [{ "nombre": "2027-1", "inicio": "2027-01-20", "fin": "2027-06-30" }]
  periodos               jsonb       NOT NULL DEFAULT '[]'::jsonb,
  politica_datos         text,
  politica_version       text        NOT NULL DEFAULT '1',
  textos_legales         text,
  contacto_email         text,
  contacto_telefono      text,
  contacto_direccion     text,
  -- Recordatorios automáticos de cobro por correo (apagados por defecto).
  recordatorios_activos  boolean     NOT NULL DEFAULT false,
  -- Asistencia mínima (%) y alertas por correo al bajar de ella (3.6).
  asistencia_minima      integer     NOT NULL DEFAULT 80,
  alertas_asistencia     boolean     NOT NULL DEFAULT false,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  updated_by             text,
  CONSTRAINT academy_configuracion_notas_check
    CHECK (nota_minima >= 0 AND nota_maxima > 0 AND nota_minima <= nota_maxima),
  CONSTRAINT academy_configuracion_mora_check
    CHECK (mora_restringido_desde > 0
           AND mora_suspendido_desde > mora_restringido_desde)
);

-- Por si la tabla ya existía sin estas columnas.
ALTER TABLE academy_configuracion
  ADD COLUMN IF NOT EXISTS asistencia_minima integer NOT NULL DEFAULT 80,
  ADD COLUMN IF NOT EXISTS alertas_asistencia boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS academy_recordatorios (
  id          serial      PRIMARY KEY,
  academy_id  integer     NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id     text        NOT NULL,
  concepto    text        NOT NULL,
  -- Días respecto al vencimiento: -3, 0, 1, 5 o 25.
  hito        integer     NOT NULL,
  canal       text        NOT NULL DEFAULT 'correo',
  destino     text,
  estado      text        NOT NULL,
  error       text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_recordatorios_estado_check
    CHECK (estado IN ('enviado', 'fallido')),
  -- Un recordatorio por cuota, hito y canal: correr el cron dos veces no
  -- duplica envíos.
  CONSTRAINT academy_recordatorios_unico
    UNIQUE (academy_id, user_id, concepto, hito, canal)
);

CREATE INDEX IF NOT EXISTS academy_recordatorios_usuario_idx
  ON academy_recordatorios (academy_id, user_id);

CREATE TABLE IF NOT EXISTS academy_autorizaciones (
  id                 serial      PRIMARY KEY,
  academy_id         integer     NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id            text        NOT NULL,
  version            text        NOT NULL,
  -- 'estudiante' o 'acudiente' (menores de edad).
  otorgada_por       text        NOT NULL,
  nombre_otorgante   text        NOT NULL,
  documento_otorgante text,
  ip                 text,
  created_at         timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_autorizaciones_otorgante_check
    CHECK (otorgada_por IN ('estudiante', 'acudiente'))
);

CREATE INDEX IF NOT EXISTS academy_autorizaciones_usuario_idx
  ON academy_autorizaciones (academy_id, user_id, created_at DESC);

COMMIT;
