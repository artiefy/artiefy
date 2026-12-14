-- Academias: solicitudes de certificado (7.1) y horarios de los grupos con
-- control de choques (3.5).
--
-- 1) academy_solicitudes_certificado: el estudiante pide un certificado;
--    si tiene deuda se avisa a Finanzas y se le ofrece un acuerdo de pago.
--    La decisión de la academia queda registrada.
-- 2) academy_grupo_horarios: día y horas de clase de cada grupo. Con ellos
--    se arma el calendario y se rechaza asignar el mismo educador o salón a
--    dos grupos a la misma hora.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_grupo_horarios;
--   DROP TABLE academy_solicitudes_certificado;

CREATE TABLE IF NOT EXISTS academy_solicitudes_certificado (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  tipo text NOT NULL,
  comentario text,
  con_deuda boolean NOT NULL DEFAULT false,
  vencido integer NOT NULL DEFAULT 0,
  quiere_acuerdo boolean NOT NULL DEFAULT false,
  fecha_limite date NOT NULL,
  -- 'pendiente', 'aprobada' o 'negada'
  estado text NOT NULL DEFAULT 'pendiente',
  decision_nota text,
  decidido_por text,
  decidido_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_solicitudes_certificado_idx
  ON academy_solicitudes_certificado (academy_id, estado, created_at);

CREATE TABLE IF NOT EXISTS academy_grupo_horarios (
  id serial PRIMARY KEY,
  grupo_id integer NOT NULL REFERENCES academy_grupos(id) ON DELETE CASCADE,
  -- 1 = lunes … 7 = domingo
  dia smallint NOT NULL CHECK (dia BETWEEN 1 AND 7),
  hora_inicio text NOT NULL,
  hora_fin text NOT NULL
);

CREATE INDEX IF NOT EXISTS academy_grupo_horarios_grupo_idx
  ON academy_grupo_horarios (grupo_id);
