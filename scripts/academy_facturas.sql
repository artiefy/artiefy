-- Academias: cola de facturación electrónica (6.6).
--
-- Cada pago aprobado deja aquí su factura por emitir, con base, IVA y el
-- tratamiento de IVA de su concepto de cobro. Finanzas la exporta para su
-- proveedor de facturación y marca cada una como emitida (con su número) o
-- con error (con el motivo visible). Solo crea una tabla vacía.

CREATE TABLE IF NOT EXISTS academy_facturas (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  pago_id integer NOT NULL UNIQUE REFERENCES academy_pagos(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  concepto text NOT NULL,
  tratamiento_iva text NOT NULL DEFAULT 'excluido',
  iva_porcentaje integer NOT NULL DEFAULT 0,
  base integer NOT NULL,
  iva integer NOT NULL DEFAULT 0,
  total integer NOT NULL,
  estado text NOT NULL DEFAULT 'pendiente',
  numero text,
  error text,
  actualizado_por text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_facturas_estado_check
    CHECK (estado IN ('pendiente', 'emitida', 'error'))
);

CREATE INDEX IF NOT EXISTS academy_facturas_academy_idx
  ON academy_facturas (academy_id, estado, created_at);
