-- Academias: aceptación del plan de pago (4.3). El estudiante (o su
-- acudiente) acepta en línea el cronograma de cuotas; se guarda quién, fecha
-- y hora, IP, versión y texto de los términos, y el cronograma aceptado, del
-- que el admin descarga un PDF.
--
-- Solo CREA una tabla vacía; no toca datos.
-- Reversible con:
--   DROP TABLE academy_plan_aceptaciones;

CREATE TABLE IF NOT EXISTS academy_plan_aceptaciones (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  -- 'estudiante' o 'acudiente'
  aceptado_por text NOT NULL,
  nombre text NOT NULL,
  documento text,
  version text NOT NULL,
  terminos text NOT NULL,
  -- [{ "concepto": "Cuota 1", "fecha": "2026-01-05", "valor": 200000 }, …]
  cronograma jsonb NOT NULL,
  valor_total integer NOT NULL,
  ip text,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_plan_aceptaciones_user_idx
  ON academy_plan_aceptaciones (academy_id, user_id, created_at);
