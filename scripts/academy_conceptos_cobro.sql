-- Academias: catálogo de conceptos de cobro (4.1).
--
-- academy_conceptos_cobro: inscripción, matrícula, mensualidad, materiales,
-- derechos de certificado o recargo, con su valor por programa y periodo y
-- su tratamiento de IVA. Los planes ya asignados guardan su propio valor:
-- cambiar un concepto para un periodo nuevo no altera los anteriores.
--
-- Solo CREA una tabla vacía; no toca datos.
-- Reversible con:
--   DROP TABLE academy_conceptos_cobro;

CREATE TABLE IF NOT EXISTS academy_conceptos_cobro (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  -- 'inscripcion', 'matricula', 'mensualidad', 'materiales',
  -- 'certificado' o 'recargo'
  tipo text NOT NULL,
  nombre text NOT NULL,
  -- null = todos los programas
  programa_id integer REFERENCES academy_programas(id) ON DELETE CASCADE,
  -- Periodo académico (p. ej. 2027-1); null = cualquiera
  periodo text,
  valor integer NOT NULL,
  -- 'excluido', 'exento' o 'gravado'
  iva text NOT NULL DEFAULT 'excluido',
  iva_porcentaje integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_conceptos_cobro_idx
  ON academy_conceptos_cobro (academy_id, programa_id, periodo);
