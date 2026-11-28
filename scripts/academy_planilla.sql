-- Planilla de asistencia de los grupos de las academias. Tablas nuevas.
CREATE TABLE IF NOT EXISTS academy_grupo_sesiones (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  grupo_id integer NOT NULL REFERENCES academy_grupos(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  titulo text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS academy_grupo_sesiones_grupo_idx ON academy_grupo_sesiones (grupo_id, fecha);
CREATE TABLE IF NOT EXISTS academy_grupo_asistencia (
  id serial PRIMARY KEY,
  sesion_id integer NOT NULL REFERENCES academy_grupo_sesiones(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  estado text NOT NULL CHECK (estado IN ('presente', 'ausente', 'tarde', 'excusa')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_grupo_asistencia_unica UNIQUE (sesion_id, user_id)
);
