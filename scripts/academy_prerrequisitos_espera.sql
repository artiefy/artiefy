-- Academias: prerrequisitos de cursos (3.2) y lista de espera de grupos (3.3).
--
-- 1) academy_programa_cursos.requiere_anterior: en un programa, el curso solo
--    se puede tomar con el curso anterior (por orden) aprobado.
-- 2) academy_grupo_espera: estudiantes en lista de espera de un grupo lleno.
--    Al liberarse un cupo entra el primero de la lista y se le avisa.
--
-- Solo AGREGA una columna (en false) y una tabla vacía; no toca datos.
-- Reversible con:
--   ALTER TABLE academy_programa_cursos DROP COLUMN requiere_anterior;
--   DROP TABLE academy_grupo_espera;

ALTER TABLE academy_programa_cursos
  ADD COLUMN IF NOT EXISTS requiere_anterior boolean NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS academy_grupo_espera (
  id serial PRIMARY KEY,
  grupo_id integer NOT NULL
    REFERENCES academy_grupos(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_grupo_espera_unica UNIQUE (grupo_id, user_id)
);

CREATE INDEX IF NOT EXISTS academy_grupo_espera_grupo_idx
  ON academy_grupo_espera (grupo_id, created_at);
