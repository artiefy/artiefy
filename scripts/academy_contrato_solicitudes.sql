-- Academias: contrato con Artiefy (7.4) y consultas y reclamos de los
-- titulares de datos (7.3).
--
-- 1) academy_contratos: aceptación de los términos de servicio y del
--    acuerdo de tratamiento de datos (la academia es responsable y Artiefy
--    encargado). Sin ella, la academia no usa su panel.
-- 2) academy_solicitudes_datos: consultas, reclamos, actualizaciones y
--    supresiones de datos con su fecha límite (10 días hábiles las
--    consultas, 15 los reclamos) y la alerta 2 días antes de vencer.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_solicitudes_datos;
--   DROP TABLE academy_contratos;

CREATE TABLE IF NOT EXISTS academy_contratos (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  version text NOT NULL,
  terminos text NOT NULL,
  aceptado_por text NOT NULL,
  nombre text NOT NULL,
  documento text,
  cargo text,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_contratos_academia_idx
  ON academy_contratos (academy_id, created_at);

CREATE TABLE IF NOT EXISTS academy_solicitudes_datos (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  -- 'consulta', 'reclamo', 'actualizacion' o 'supresion'
  tipo text NOT NULL,
  nombre text NOT NULL,
  documento text NOT NULL,
  email text NOT NULL,
  descripcion text NOT NULL,
  fecha_limite date NOT NULL,
  -- 'abierta' o 'respondida'
  estado text NOT NULL DEFAULT 'abierta',
  respuesta text,
  respondida_por text,
  respondida_at timestamptz,
  alerta_enviada boolean NOT NULL DEFAULT false,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_solicitudes_datos_academia_idx
  ON academy_solicitudes_datos (academy_id, estado, fecha_limite);
