-- Academias: datos completos de programas y grupos (requisitos 3.1, 3.2, 3.3
-- y 7.5 de Artiefy Academy). Solo AGREGA columnas; no borra ni cambia datos,
-- salvo llenar `estado` de los programas a partir de `is_active`.
--
-- Ejecutar ANTES de desplegar el código que las usa.
--
-- Reversible con:
--   ALTER TABLE academy_programas
--     DROP COLUMN nombre_certificado, DROP COLUMN tipo, DROP COLUMN horas,
--     DROP COLUMN registro_etdh, DROP COLUMN tipo_certificado,
--     DROP COLUMN estado;
--   ALTER TABLE academy_programa_cursos DROP COLUMN orden, DROP COLUMN horas;
--   ALTER TABLE academy_grupos
--     DROP COLUMN educador_id, DROP COLUMN modalidad, DROP COLUMN horario,
--     DROP COLUMN lugar, DROP COLUMN cupo, DROP COLUMN fecha_inicio,
--     DROP COLUMN fecha_fin;

BEGIN;

-- Programas -----------------------------------------------------------------
ALTER TABLE academy_programas
  -- Nombre que sale en el certificado (aparte del nombre comercial `title`).
  ADD COLUMN IF NOT EXISTS nombre_certificado text,
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'curso_libre',
  ADD COLUMN IF NOT EXISTS horas integer,
  -- Número del acto de registro del programa ante la secretaría (ETDH).
  ADD COLUMN IF NOT EXISTS registro_etdh text,
  ADD COLUMN IF NOT EXISTS tipo_certificado text,
  ADD COLUMN IF NOT EXISTS estado text NOT NULL DEFAULT 'activo';

UPDATE academy_programas
   SET estado = CASE WHEN is_active THEN 'activo' ELSE 'archivado' END;

ALTER TABLE academy_programas
  DROP CONSTRAINT IF EXISTS academy_programas_tipo_check,
  ADD CONSTRAINT academy_programas_tipo_check CHECK (
    tipo IN ('formacion_laboral', 'formacion_academica', 'curso_libre', 'diplomado')
  ),
  DROP CONSTRAINT IF EXISTS academy_programas_estado_check,
  ADD CONSTRAINT academy_programas_estado_check CHECK (
    estado IN ('borrador', 'activo', 'archivado')
  ),
  DROP CONSTRAINT IF EXISTS academy_programas_horas_check,
  ADD CONSTRAINT academy_programas_horas_check CHECK (horas IS NULL OR horas > 0);

-- Cursos dentro del programa: orden y horas de cada uno --------------------
ALTER TABLE academy_programa_cursos
  ADD COLUMN IF NOT EXISTS orden integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS horas integer;

-- Grupos --------------------------------------------------------------------
ALTER TABLE academy_grupos
  -- Cuenta de Clerk del educador (fila de academy_users de esa academia).
  ADD COLUMN IF NOT EXISTS educador_id text,
  ADD COLUMN IF NOT EXISTS modalidad text,
  ADD COLUMN IF NOT EXISTS horario text,
  -- Salón (presencial) o enlace de clase (virtual).
  ADD COLUMN IF NOT EXISTS lugar text,
  ADD COLUMN IF NOT EXISTS cupo integer,
  ADD COLUMN IF NOT EXISTS fecha_inicio date,
  ADD COLUMN IF NOT EXISTS fecha_fin date;

ALTER TABLE academy_grupos
  DROP CONSTRAINT IF EXISTS academy_grupos_modalidad_check,
  ADD CONSTRAINT academy_grupos_modalidad_check CHECK (
    modalidad IS NULL OR modalidad IN ('presencial', 'virtual', 'mixta')
  ),
  DROP CONSTRAINT IF EXISTS academy_grupos_cupo_check,
  ADD CONSTRAINT academy_grupos_cupo_check CHECK (cupo IS NULL OR cupo > 0),
  DROP CONSTRAINT IF EXISTS academy_grupos_fechas_check,
  ADD CONSTRAINT academy_grupos_fechas_check CHECK (
    fecha_inicio IS NULL OR fecha_fin IS NULL OR fecha_fin >= fecha_inicio
  );

CREATE INDEX IF NOT EXISTS academy_grupos_educador_idx
  ON academy_grupos (academy_id, educador_id);

COMMIT;
