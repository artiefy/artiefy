-- Prueba de restauración (requisito 8.6). SOLO LECTURA: no cambia nada.
--
-- Se corre DOS veces con la misma fecha de corte:
--   1) en la rama de Neon restaurada a esa fecha (la copia), y
--   2) en producción.
-- Si la copia está bien, las dos salidas son iguales fila por fila: mismos
-- estudiantes, mismos pagos y mismo valor de los programas por academia, que
-- es de donde sale el saldo de cartera. La huella (md5) resume los pagos uno
-- por uno: si coincide, los pagos son idénticos.
--
-- Cambia la fecha de corte (hora de Colombia) en las dos corridas.

WITH corte AS (
  SELECT (timestamp '2026-12-01 00:00' AT TIME ZONE 'America/Bogota') AS t
),
estudiantes AS (
  SELECT u.academy_id, count(*) AS estudiantes
  FROM academy_users u, corte
  WHERE u.role = 'estudiante' AND u.created_at <= corte.t
  GROUP BY u.academy_id
),
pagos AS (
  SELECT
    p.academy_id,
    count(*) AS pagos,
    coalesce(sum(p.monto) FILTER (WHERE p.estado = 'pagado'), 0) AS recaudado,
    md5(string_agg(
      p.id || ':' || p.user_id || ':' || p.concepto || ':' || p.monto || ':' ||
      p.fecha || ':' || p.estado,
      '|' ORDER BY p.id
    )) AS huella_pagos
  FROM academy_pagos p, corte
  WHERE p.created_at <= corte.t
  GROUP BY p.academy_id
),
programas AS (
  -- valor_programa se guarda como texto ("1.200.000" o "1200000").
  SELECT
    d.academy_id,
    coalesce(sum(nullif(regexp_replace(d.datos ->> 'valor_programa', '\D', '', 'g'), '')::bigint), 0)
      AS valor_programas,
    count(*) FILTER (WHERE d.updated_at > corte.t) AS editados_despues_del_corte
  FROM academy_estudiante_datos d, corte
  GROUP BY d.academy_id
)
SELECT
  a.slug,
  coalesce(e.estudiantes, 0) AS estudiantes,
  coalesce(p.pagos, 0) AS pagos,
  coalesce(p.recaudado, 0) AS recaudado,
  coalesce(g.valor_programas, 0) AS valor_programas,
  coalesce(g.valor_programas, 0) - coalesce(p.recaudado, 0) AS saldo_bruto,
  p.huella_pagos,
  coalesce(g.editados_despues_del_corte, 0) AS editados_despues_del_corte
FROM academies a
LEFT JOIN estudiantes e ON e.academy_id = a.id
LEFT JOIN pagos p ON p.academy_id = a.id
LEFT JOIN programas g ON g.academy_id = a.id
ORDER BY a.slug;
