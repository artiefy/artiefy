-- Academias: pasarela PayU propia de cada academia (6.1, 6.2, 6.4).
--
-- 1) academy_payu: credenciales de la cuenta PayU de la academia. La API key
--    se guarda cifrada (AES-256-GCM) y nunca se devuelve al navegador.
-- 2) academy_transacciones_payu: cada intento de pago en línea con su
--    referencia única y su estado (pendiente, aprobado, rechazado,
--    reversado). La confirmación de PayU es idempotente: un pago aprobado
--    se registra una sola vez aunque PayU confirme dos veces.
--
-- Solo CREA dos tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_transacciones_payu;
--   DROP TABLE academy_payu;

CREATE TABLE IF NOT EXISTS academy_payu (
  academy_id integer PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  merchant_id text NOT NULL,
  account_id text NOT NULL,
  api_key_cifrada text NOT NULL,
  -- 'sandbox' o 'produccion' (fuera de producción siempre es sandbox)
  modo text NOT NULL DEFAULT 'sandbox',
  activo boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);

CREATE TABLE IF NOT EXISTS academy_transacciones_payu (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  referencia text NOT NULL UNIQUE,
  concepto text NOT NULL,
  monto integer NOT NULL,
  -- 'pendiente', 'aprobado', 'rechazado' o 'reversado'
  estado text NOT NULL DEFAULT 'pendiente',
  metodo text,
  payu_transaccion text,
  pago_id integer REFERENCES academy_pagos(id) ON DELETE SET NULL,
  detalle text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_transacciones_payu_idx
  ON academy_transacciones_payu (academy_id, estado, created_at);
