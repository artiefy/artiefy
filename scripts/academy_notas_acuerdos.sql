-- Academias: cierre de notas (3.7) y acuerdos de pago (4.8).
--
-- 1) academy_cierres_notas: cierre de las notas de un curso por periodo.
--    Con el curso cerrado, cambiar una nota exige motivo.
-- 2) academy_notas_cambios: auditoría de cada nota cambiada después del
--    cierre (anterior, nueva, motivo, quién y cuándo).
-- 3) academy_acuerdos_pago: Finanzas reestructura el saldo vencido en
--    cuotas nuevas; el estudiante lo acepta en línea y las cuotas originales
--    quedan "en acuerdo".
--
-- Solo CREA tres tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_acuerdos_pago;
--   DROP TABLE academy_notas_cambios;
--   DROP TABLE academy_cierres_notas;

CREATE TABLE IF NOT EXISTS academy_cierres_notas (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  course_id integer NOT NULL REFERENCES academy_courses(id) ON DELETE CASCADE,
  periodo text,
  cerrado_por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  reabierto_por text,
  reabierto_at timestamptz,
  motivo_reapertura text
);

CREATE INDEX IF NOT EXISTS academy_cierres_notas_curso_idx
  ON academy_cierres_notas (course_id, created_at);

CREATE TABLE IF NOT EXISTS academy_notas_cambios (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  course_id integer NOT NULL,
  activity_id integer NOT NULL,
  user_id text NOT NULL,
  nota_anterior real,
  nota_nueva real,
  motivo text NOT NULL,
  por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_notas_cambios_curso_idx
  ON academy_notas_cambios (academy_id, course_id, created_at);

CREATE TABLE IF NOT EXISTS academy_acuerdos_pago (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  -- Cuotas originales vencidas que entran al acuerdo (p. ej. ["Cuota 3"]).
  originales jsonb NOT NULL,
  -- [{ "concepto": "Acuerdo 1", "fecha": "2027-01-05", "valor": 150000 }, …]
  cuotas jsonb NOT NULL,
  saldo integer NOT NULL,
  -- 'propuesto', 'aceptado' o 'anulado'
  estado text NOT NULL DEFAULT 'propuesto',
  creado_por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  aceptado_at timestamptz,
  aceptado_nombre text,
  aceptado_ip text,
  anulado_por text,
  anulado_at timestamptz
);

CREATE INDEX IF NOT EXISTS academy_acuerdos_pago_user_idx
  ON academy_acuerdos_pago (academy_id, user_id, created_at);
