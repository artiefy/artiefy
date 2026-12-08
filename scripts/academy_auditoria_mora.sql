-- Academias: auditoría inalterable (8.5) y recálculo diario de la mora (5.2).
--
-- 1) Las tablas de auditoría (academy_logs y academy_notas_cambios) solo
--    aceptan INSERT: ningún rol, ni el admin, puede editar ni borrar una
--    entrada. Solo se borran cuando se elimina la academia completa.
-- 2) academy_mora_estado guarda el último estado de mora de cada estudiante
--    y academy_mora_corridas el registro diario de la tarea (cuántos se
--    revisaron y cuántos cambiaron). Correrla dos veces no duplica cambios.
--
-- No toca datos existentes. Reversible con:
--   DROP TRIGGER academy_logs_solo_insertar ON academy_logs;
--   DROP TRIGGER academy_notas_cambios_solo_insertar ON academy_notas_cambios;
--   DROP FUNCTION academy_auditoria_inalterable();
--   DROP TABLE academy_mora_corridas;
--   DROP TABLE academy_mora_estado;

CREATE OR REPLACE FUNCTION academy_auditoria_inalterable()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  -- Borrar solo si la academia ya no existe (ON DELETE CASCADE).
  IF TG_OP = 'DELETE'
     AND NOT EXISTS (SELECT 1 FROM academies WHERE id = OLD.academy_id) THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION 'La auditoría no se puede modificar ni borrar.';
END;
$$;

DROP TRIGGER IF EXISTS academy_logs_solo_insertar ON academy_logs;
CREATE TRIGGER academy_logs_solo_insertar
  BEFORE UPDATE OR DELETE ON academy_logs
  FOR EACH ROW EXECUTE FUNCTION academy_auditoria_inalterable();

DROP TRIGGER IF EXISTS academy_notas_cambios_solo_insertar ON academy_notas_cambios;
CREATE TRIGGER academy_notas_cambios_solo_insertar
  BEFORE UPDATE OR DELETE ON academy_notas_cambios
  FOR EACH ROW EXECUTE FUNCTION academy_auditoria_inalterable();

CREATE TABLE IF NOT EXISTS academy_mora_estado (
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  user_id text NOT NULL,
  estado text NOT NULL,
  desde timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (academy_id, user_id)
);

CREATE TABLE IF NOT EXISTS academy_mora_corridas (
  id serial PRIMARY KEY,
  academy_id integer NOT NULL REFERENCES academies(id) ON DELETE CASCADE,
  fecha date NOT NULL,
  revisados integer NOT NULL,
  cambios integer NOT NULL,
  -- [{ "userId": "...", "nombre": "...", "de": "al_dia", "a": "restringido" }]
  detalle jsonb NOT NULL DEFAULT '[]'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT academy_mora_corridas_dia UNIQUE (academy_id, fecha)
);
