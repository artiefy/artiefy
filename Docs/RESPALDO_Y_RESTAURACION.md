# Respaldo y prueba de restauración (academias, requisito 8.6)

## Qué respaldo hay

- **Base de datos (Neon):** copias continuas con restauración a cualquier
  momento dentro de la ventana de historial del plan de Neon (_Settings ›
  Storage › History retention_). No hay que programar nada: Neon guarda el
  historial solo.
- **Archivos (S3):** documentos, comprobantes y logos viven en el bucket de
  Artiefy, separados por academia. Para poder recuperar un archivo borrado o
  reemplazado, el bucket debe tener **Versioning** activado (_S3 › bucket ›
  Properties › Bucket Versioning_).

## Prueba trimestral (marzo, junio, septiembre y diciembre)

Dura unos 15 minutos y **no toca producción**.

1. En la consola de Neon, abre el proyecto de Artiefy y ve a **Branches ›
   Create branch**.
2. Elige **Point in time** y una fecha de corte, por ejemplo el primer día del
   mes a las 00:00 (hora de Colombia). Ponle un nombre como
   `prueba-restauracion-2026-12`.
3. Abre el **SQL Editor** sobre esa rama nueva y corre
   `scripts/verificar_restauracion.sql` con la misma fecha de corte en la
   primera línea del `WITH`. Guarda el resultado.
4. Cambia el SQL Editor a la rama **main** (producción) y corre la misma
   consulta, con la misma fecha. Es de solo lectura.
5. Compara las dos tablas fila por fila:
   - `estudiantes`, `pagos`, `recaudado` y `huella_pagos` deben ser iguales.
   - `valor_programas` y `saldo_bruto` deben ser iguales en las academias
     donde `editados_despues_del_corte` es 0. Si es mayor que 0, la diferencia
     viene de ediciones hechas después del corte, no de la copia.
6. Anota el resultado en la tabla de abajo y **borra la rama** de prueba
   (_Branches › … › Delete_), para no pagar almacenamiento de más.

Si algo no coincide sin explicación, la prueba falla: avisa a dirección de
tecnología antes de que se necesite una restauración real.

## Registro de pruebas

| Fecha de la prueba | Fecha de corte | Rama | Resultado | Responsable |
| ------------------ | -------------- | ---- | --------- | ----------- |
|                    |                |      |           |             |
