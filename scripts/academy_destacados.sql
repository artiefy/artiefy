-- Cursos Top / Destacados de las academias. Tabla nueva.
CREATE TABLE IF NOT EXISTS academy_cursos_destacados (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  course_id integer NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  tipo text NOT NULL CHECK (tipo IN ('top', 'destacado')),
  CONSTRAINT academy_cursos_destacados_unica UNIQUE (course_id, tipo)
);
CREATE INDEX IF NOT EXISTS academy_cursos_destacados_academy_idx ON academy_cursos_destacados (academy_id);
