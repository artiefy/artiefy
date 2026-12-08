-- Academias: recargo por mora con tope de usura (4.7) y política de
-- devolución por retiro (4.9).
--
-- 1) academy_tasa_usura: tasa de usura vigente (efectiva anual) que el
--    super-admin de Artiefy carga cada mes. Ninguna academia puede poner un
--    interés de mora por encima de la vigente.
-- 2) academy_cobro: por academia, el recargo por mora (ninguno, valor fijo
--    por cuota vencida o interés efectivo anual) y el % de devolución de lo
--    pagado por adelantado cuando un estudiante se retira.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_cobro;
--   DROP TABLE academy_tasa_usura;

CREATE TABLE IF NOT EXISTS academy_tasa_usura (
  id serial PRIMARY KEY,
  -- Primer día del mes en que rige (la Superfinanciera la certifica por mes).
  vigente_desde date NOT NULL UNIQUE,
  -- Efectiva anual, en porcentaje (p. ej. 26.76).
  tasa_ea real NOT NULL,
  creado_por text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS academy_cobro (
  academy_id integer PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  -- 'ninguno', 'fijo' o 'interes'
  recargo_tipo text NOT NULL DEFAULT 'ninguno',
  -- Pesos por cuota vencida (recargo fijo).
  recargo_valor integer NOT NULL DEFAULT 0,
  -- Interés de mora efectivo anual, en porcentaje.
  interes_mora_ea real NOT NULL DEFAULT 0,
  -- % que se devuelve de lo pagado por cuotas posteriores al retiro.
  devolucion_porcentaje integer NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
