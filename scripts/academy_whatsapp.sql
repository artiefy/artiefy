-- Academias: recordatorios de cobro por WhatsApp (5.3).
--
-- Una fila por academia que activa el canal. Meta solo permite escribir a
-- quien no ha hablado en 24 h con una PLANTILLA aprobada; la academia indica
-- su nombre e idioma. Solo crea una tabla vacía: no toca datos.

CREATE TABLE IF NOT EXISTS academy_recordatorios_whatsapp (
  academy_id integer PRIMARY KEY REFERENCES academies(id) ON DELETE CASCADE,
  activo boolean NOT NULL DEFAULT false,
  plantilla text NOT NULL,
  idioma text NOT NULL DEFAULT 'es',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by text
);
