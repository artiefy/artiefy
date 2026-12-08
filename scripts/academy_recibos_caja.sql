-- Academias: recibos (6.5) y caja con cierre diario (6.7).
--
-- 1) academy_recibos: un recibo por pago, con consecutivo propio de cada
--    academia, la cuota a la que se aplicó, el medio de pago y el saldo que
--    quedó. Se envía en PDF por correo al pagador.
-- 2) academy_cierres_caja: cierre de caja de un día con el recaudo por medio
--    de pago. Un pago de un día cerrado solo se corrige con nota y con
--    permiso Finanzas.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_cierres_caja;
--   DROP TABLE academy_recibos;

CREATE TABLE IF NOT EXISTS academy_recibos (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  consecutivo integer NOT NULL,
  pago_id integer NOT NULL UNIQUE REFERENCES academy_pagos(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  concepto text NOT NULL,
  monto integer NOT NULL,
  fecha date NOT NULL,
  metodo text,
  saldo_restante integer NOT NULL,
  enviado_a text,
  enviado_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_recibos_consecutivo UNIQUE (academy_id, consecutivo)
);

CREATE INDEX IF NOT EXISTS academy_recibos_fecha_idx
  ON academy_recibos (academy_id, fecha);

CREATE TABLE IF NOT EXISTS academy_cierres_caja (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  total integer NOT NULL,
  -- { "Efectivo": 200000, "Transferencia": 150000 }
  por_metodo jsonb NOT NULL,
  pagos integer NOT NULL,
  recibos_total integer NOT NULL,
  cerrado_por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_cierres_caja_dia UNIQUE (academy_id, fecha)
);
