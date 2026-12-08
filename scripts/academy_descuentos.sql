-- Academias: descuentos y becas (4.4). Por porcentaje o por valor, para un
-- estudiante (individual, convenio o grupo familiar), con motivo. Quedan
-- "pendiente" hasta que los apruebe alguien con permiso Finanzas; solo los
-- aprobados bajan el valor del plan.
--
-- Solo CREA una tabla vacía; no toca datos.
-- Reversible con:
--   DROP TABLE academy_descuentos;

CREATE TABLE IF NOT EXISTS academy_descuentos (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  -- 'estudiante', 'convenio' o 'familiar'
  alcance text NOT NULL DEFAULT 'estudiante',
  -- Nombre del convenio o del grupo familiar.
  referencia text,
  -- 'porcentaje' (1 a 100) o 'valor' (pesos)
  tipo text NOT NULL,
  valor integer NOT NULL,
  motivo text NOT NULL,
  -- 'pendiente', 'aprobado', 'rechazado' o 'anulado'
  estado text NOT NULL DEFAULT 'pendiente',
  creado_por text NOT NULL,
  revisado_por text,
  revisado_at timestamptz,
  nota_revision text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_descuentos_user_idx
  ON academy_descuentos (academy_id, user_id);
