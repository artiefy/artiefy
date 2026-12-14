-- Academias: plantillas de plan de pago (4.2).
--
-- academy_planes_pago: contado o N cuotas, cuota inicial, periodicidad
-- (mensual o quincenal), día de vencimiento y descuento por pago de
-- contado. Al aplicarla a un estudiante se copian esos valores a su plan.
--
-- Solo CREA una tabla vacía; no toca datos.
-- Reversible con:
--   DROP TABLE academy_planes_pago;

CREATE TABLE IF NOT EXISTS academy_planes_pago (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  nombre text NOT NULL,
  -- 'contado' o 'cuotas'
  tipo text NOT NULL,
  numero_cuotas integer NOT NULL DEFAULT 1,
  cuota_inicial integer NOT NULL DEFAULT 0,
  -- 'mensual' o 'quincenal'
  periodicidad text NOT NULL DEFAULT 'mensual',
  -- 1 a 28; null = el mismo día de la fecha de inicio
  dia_vencimiento integer,
  -- % de descuento por pago de contado (queda pendiente de Finanzas)
  descuento_contado integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_planes_pago_nombre UNIQUE (academy_id, nombre)
);
