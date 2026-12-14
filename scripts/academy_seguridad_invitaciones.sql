-- Academias: seguridad de acceso (2.7) e invitaciones por enlace (2.4).
--
-- 1) academy_seguridad: por academia, exigir segundo factor a sus
--    administradores y cerrar su sesión tras N minutos sin actividad.
--    Sin fila, nada de eso se exige (para no dejar a nadie por fuera).
-- 2) academy_invitaciones: invitación por correo con enlace de un solo uso
--    que vence a las 72 horas. Se guarda el hash del token, nunca el token.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_invitaciones;
--   DROP TABLE academy_seguridad;

CREATE TABLE IF NOT EXISTS academy_seguridad (
  academy_id integer PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  exigir_segundo_factor boolean NOT NULL DEFAULT false,
  -- 0 = sin cierre por inactividad.
  inactividad_minutos integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

CREATE TABLE IF NOT EXISTS academy_invitaciones (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  email text NOT NULL,
  nombre text NOT NULL,
  rol text NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expira_at timestamptz NOT NULL,
  usada_at timestamptz,
  creado_por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_invitaciones_academia_idx
  ON academy_invitaciones (academy_id, created_at);
