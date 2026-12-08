-- Academias: anuncios (8.4) y suscripción de la academia con Artiefy (5.9).
--
-- 1) academy_anuncios y academy_anuncio_envios: anuncio por correo, con la
--    marca de la academia, a un grupo, un programa o todos (con o sin
--    acudientes), y el historial de cada envío (entregado o fallido).
-- 2) academy_suscripcion: estado de la suscripción de la academia con
--    Artiefy (al día, en mora o suspendida). En mora el admin pierde las
--    funciones de gestión, pero los datos nunca se borran y la exportación
--    sigue disponible. Sin fila, la academia está al día.
--
-- Solo CREA tablas vacías; no toca datos.
-- Reversible con:
--   DROP TABLE academy_anuncio_envios;
--   DROP TABLE academy_anuncios;
--   DROP TABLE academy_suscripcion;

CREATE TABLE IF NOT EXISTS academy_anuncios (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  -- 'todos', 'grupo' o 'programa'
  destino_tipo text NOT NULL,
  destino_id integer,
  destino_nombre text NOT NULL,
  asunto text NOT NULL,
  mensaje text NOT NULL,
  incluir_acudientes boolean NOT NULL DEFAULT false,
  total integer NOT NULL DEFAULT 0,
  entregados integer NOT NULL DEFAULT 0,
  fallidos integer NOT NULL DEFAULT 0,
  creado_por text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_anuncios_academia_idx
  ON academy_anuncios (academy_id, created_at);

CREATE TABLE IF NOT EXISTS academy_anuncio_envios (
  id serial PRIMARY KEY,
  anuncio_id integer NOT NULL REFERENCES academy_anuncios(id) ON DELETE CASCADE,
  email text NOT NULL,
  -- 'estudiante' o 'acudiente'
  tipo text NOT NULL,
  -- 'entregado' o 'fallido'
  estado text NOT NULL,
  error text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS academy_anuncio_envios_anuncio_idx
  ON academy_anuncio_envios (anuncio_id);

CREATE TABLE IF NOT EXISTS academy_suscripcion (
  academy_id integer PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  -- 'al_dia', 'mora' o 'suspendida'
  estado text NOT NULL DEFAULT 'al_dia',
  nota text,
  updated_by text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
