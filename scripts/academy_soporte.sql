-- Academias: modo soporte de Artiefy (2.3).
--
-- academy_soporte_sesiones: el super-admin de Artiefy abre una sesión de
-- soporte (con motivo, vence a las 2 horas) para entrar al panel de una
-- academia. Queda quién, cuándo, en qué academia y por qué; lo que cambia
-- en esa sesión queda en el registro de actividad marcado como soporte.
--
-- Solo CREA una tabla vacía; no toca datos.
-- Reversible con:
--   DROP TABLE academy_soporte_sesiones;

CREATE TABLE IF NOT EXISTS academy_soporte_sesiones (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  email text NOT NULL,
  motivo text NOT NULL,
  inicio timestamptz NOT NULL DEFAULT now(),
  expira timestamptz NOT NULL,
  fin timestamptz
);

CREATE INDEX IF NOT EXISTS academy_soporte_sesiones_idx
  ON academy_soporte_sesiones (academy_id, user_id, expira);
