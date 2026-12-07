-- Academias: isotipo (ícono de la marca, sin texto). Se usa en el menú
-- lateral cerrado y como favicon cuando no hay uno propio.
--
-- Solo AGREGA una columna vacía a academy_ajustes; no toca datos.
-- Reversible con:
--   ALTER TABLE academy_ajustes DROP COLUMN isotipo_key;

ALTER TABLE academy_ajustes
  ADD COLUMN IF NOT EXISTS isotipo_key text;
