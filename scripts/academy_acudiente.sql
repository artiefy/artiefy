-- Academias: rol Acudiente (2.6 y 2.1).
--
-- Permite el rol 'acudiente' en academy_users. El acudiente entra con su
-- propia cuenta y ve solo a los estudiantes que lo tienen como acudiente.
--
-- No toca datos. Reversible con (si no hay cuentas de acudiente):
--   ALTER TABLE academy_users DROP CONSTRAINT academy_users_role_check;
--   ALTER TABLE academy_users ADD CONSTRAINT academy_users_role_check
--     CHECK (role IN ('super-admin', 'educador', 'estudiante'));

ALTER TABLE academy_users DROP CONSTRAINT IF EXISTS academy_users_role_check;

ALTER TABLE academy_users ADD CONSTRAINT academy_users_role_check
  CHECK (role IN ('super-admin', 'educador', 'estudiante', 'acudiente'));
