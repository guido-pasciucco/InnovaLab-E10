# Fase 1 — Especificación de implementación del Change Log

> **Alcance:** cómo se implementa el registro de cambios de Numora en esta fase.
> **Fuera de alcance:** snapshots, reconstrucción histórica, generación de versiones, comparación de estados, Event Sourcing, colas y trabajos asíncronos. Esos temas están en [ideas y trabajo diferido](../otros/change-log-ideas-futuras.md).
> **Estado:** fase 1 implementada. D1, D2 y D3 están resueltas más abajo.

## 1. Qué se implementa

1. Una tabla `changes` de solo inserción, con índices.
2. Una función `recordChanges` invocada explícitamente desde los casos de uso que guardan datos de negocio.
3. Un diff por campo que escribe el valor anterior y el nuevo.
4. Una consulta de historial por entidad, por rango de fechas y por actor.
5. Tests del contrato de registro.

Las tablas de negocio siguen siendo la fuente de verdad. `changes` es un derivado: si se pierde, la aplicación continúa funcionando con el estado actual.

## 2. Reglas vigentes

**R1 — El disparador es el guardado confirmado, no la acción del usuario.**

> «no se si aria falta registrar cada accion realizada con change log o directamente solo cuando el usuario quiera guardar la vercion, no le veo la utilidad de guardar cada accion para mi aplicacion»

Se registra cuando se persiste un cambio de datos de negocio. No se registran clics, navegación, peticiones de lectura, tecleos ni formularios sin guardar. Guardar sin cambios produce cero filas.

**R2 — Registro y dato se escriben en la misma transacción.**

Si falla cualquiera de los dos, se revierte todo. Nunca queda un dato cambiado sin su registro ni un registro sin su dato.

**R3 — El historial es inmutable.**

La tabla rechaza `UPDATE` y `DELETE` desde la aplicación. Las correcciones no sobrescriben registros existentes.

**R4 — Una fila por campo modificado.**

La función calcula el diff entre el estado anterior y el nuevo. En una creación, `before` es `null` para cada campo. Un guardado que cambia tres campos produce tres filas con el mismo `change_set_id`.

**R5 — El baseline es el primer dato real.**

> «ponele que no tengo datos reales ahora en la aplicacion, por lo qeu se creen seran los que se usen como base principal»

No hay datos previos que migrar. El historial empieza con el primer registro, sin backfill.

**R6 — El historial se puede consultar.**

Debe existir una consulta que devuelva campo, valor anterior, valor nuevo, actor y fecha, filtrable por entidad y por rango de fechas.

## 3. Modelo de datos

```sql
CREATE TABLE changes (
  id            uuid PRIMARY KEY,
  change_set_id uuid        NOT NULL,  -- agrupa las filas de un mismo guardado
  user_id       uuid        NOT NULL,  -- dueño; sin FK para que el historial sobreviva al borrado
  entity_type   text        NOT NULL,  -- tipo de entidad de negocio
  entity_id     text        NOT NULL,  -- sobrevive al borrado de la entidad
  field         text        NOT NULL,
  before        jsonb,                 -- null en creación
  after         jsonb,                 -- null en borrado
  actor_id      uuid,                  -- sujeto a D2
  reason        text,
  occurred_at   timestamptz NOT NULL DEFAULT now(),
  recorded_at   timestamptz NOT NULL DEFAULT now(),
  request_id    text,
  schema_version int        NOT NULL DEFAULT 1
);
CREATE INDEX changes_entity_idx ON changes (entity_type, entity_id, occurred_at DESC);
CREATE INDEX changes_time_idx   ON changes (occurred_at DESC);
CREATE INDEX changes_set_idx    ON changes (change_set_id);
```

`entity_id` se guarda como texto para que el historial sobreviva si la entidad se elimina. `schema_version` etiqueta la forma del payload para poder interpretarlo en el futuro. `user_id` no es foreign key: borrar un usuario no debe borrar su historial, pero toda consulta filtra por el `userId` verificado del llamador.

`before` y `after` se escriben como un objeto `{ "value": ... }`. Un escalar suelto sufre doble parseo entre postgres-js y Drizzle: el string `"250"` se lee como el número `250`. El envoltorio conserva la precisión decimal. Las consultas del servicio lo desenvuelven antes de devolverlo.

`UPDATE` y `DELETE` se rechazan con un trigger de base de datos creado en la migración `custom` `drizzle/20261129062756_changes_append_only.sql`, no solo por convención de aplicación.

## 4. Contrato de código

```
recordChanges(tx, userId, {
  entityType, entityId,
  before, after,          // estados completos; la función calcula el diff
  actorId, reason,
  changeSetId, requestId,
  excludeFields, collections
}) -> void
```

Uso dentro de un caso de uso:

```
saveSupply(before, input, userId):
  tx = begin()
  after = tx.update(input)
  recordChanges(tx, userId, { entityType: "Supply", entityId: after.id,
                              before, after })
  commit()
```

La llamada es explícita: no se usan interceptores, middleware del ORM ni triggers en esta fase.

## 5. Reglas del diff

1. Solo campos cuyo valor normalizado cambió. Esto evita filas falsas por diferencias de representación, por ejemplo `1200` contra `1200.0`.
2. Creación: una fila por campo con `before = null`.
3. Resultados derivados del cálculo: excluidos. Se registran únicamente los datos ingresados.
4. Campos internos de persistencia: excluidos.
5. Campos anidados y colecciones: se registran por elemento, nunca como un único `jsonb`. En las recetas, una fila por línea con `entity_type = "ProductIngredient"` y `entity_id = "<productId>:<supplyId>"`; los campos son `quantity` y `unit`. La identidad es la clave de negocio porque `product_ingredients.id` se regenera en cada guardado.
6. Los valores monetarios y las cantidades conservan precisión decimal; no se convierten a coma flotante.

## 6. Consultas

```sql
-- historial de una entidad
SELECT field, before, after, actor_id, reason, occurred_at
FROM changes
WHERE entity_type = $1 AND entity_id = $2
ORDER BY occurred_at DESC;

-- qué pasó en un rango
SELECT entity_type, entity_id, field, before, after, occurred_at
FROM changes
WHERE occurred_at >= $1 AND occurred_at < $2
ORDER BY occurred_at;

-- por actor
SELECT entity_type, entity_id, field, before, after
FROM changes
WHERE actor_id = $1
ORDER BY occurred_at DESC;
```

## 7. Verificación

| Caso | Resultado esperado |
|------|--------------------|
| Guardar sin cambios | 0 filas |
| Cambiar un campo | 1 fila con `before`/`after` correctos |
| Cambiar varios campos en un guardado | Una fila por campo, con el mismo `change_set_id` |
| Crear una entidad | Una fila por campo con `before = null` |
| Fallar después de la escritura | 0 filas, transacción revertida |
| `UPDATE` o `DELETE` sobre `changes` | Rechazado |
| Cambiar un resultado derivado | 0 filas |
| Consultar por rango | Solo las filas del período, ordenadas |

Los tests pasan por la interfaz pública de registro y verifican también lo que quedó persistido, no solo el valor devuelto.

## 8. Decisiones resueltas

- **D1 — Entidades de la fase 1.** Insumos (`Supply`), gastos fijos del período (`PeriodCostLine`) y productos (`Product`), con sus líneas de receta (`ProductIngredient`). Se cablearon los guardados confirmados de `lib/services/supplies.ts`, `lib/services/business-cost.ts` y `lib/services/products.ts`. Los resultados derivados (CVU, totales) quedan fuera.
- **D2 — `actor_id`.** Se mantiene `null`: no existe identidad ni `requestId` en la capa de casos de uso. Se agregó `user_id` para el filtro de dueño, que es un dato distinto del autor. La consulta por actor queda implementada y lista para cuando haya identidad.
- **D3 — Colecciones.** Registro individual por línea de receta con clave `(productId, supplyId)`, no por `product_ingredients.id` ni como un `jsonb` con la colección completa. El diff se calcula comparando la lectura previa de la receta con la nueva dentro de la misma transacción.

## 9. Criterios de aceptación

- [x] Las reglas R1–R6 están implementadas y verificadas — `bun run test` (1296 tests) y `bun run test:int` (354 tests), incluidos 8 unitarios del diff, 7 de integración del log y 9 probes de contrato independientes.
- [x] Ninguna interacción sin guardado genera filas — `recordChanges` se llama solo desde los casos de uso de escritura; el caso «guardar sin cambios produce cero filas» está verificado.
- [x] El historial cubre desde el primer dato real del sistema — la creación de entidad escribe una fila por campo con `before = null`; no hay backfill.
- [x] La tabla rechaza `UPDATE` y `DELETE` — verificado por el trigger en la migración `custom` con un test de integración.
- [x] D1, D2 y D3 están resueltas — ver sección 8 y el documento ODD `odd/tasks/fase-1-change-log.md`.

## 10. Log

**L1** — «bueno vamos creando el documento de espoesificaciones para la fase 1»

**L2** — El disparador del registro es el guardado confirmado de datos de negocio. Se descarta registrar cada acción del usuario y también registrar recién al generar una versión.

**L3** — Como no hay datos reales, el historial arranca con el primer registro y no requiere migración.

**L4** — Se separa esta especificación de implementación de las ideas diferidas, que viven en [otro documento](../otros/change-log-ideas-futuras.md).

**L5** — «implementa la face 1 usando gentle explore y odd». Implementación realizada bajo ODD con `odd/tasks/fase-1-change-log.md`: tabla `changes` en `lib/db/changes/`, motor de diff puro en `lib/services/change-log-diff.ts`, registro y consultas en `lib/services/change-log.ts`, cableado en los guardados de insumos, gastos fijos y productos, dos migraciones (tabla + trigger de inmutabilidad) y tests unitarios e de integración co-localizados.

**L6** — Se agregó `user_id` a la tabla para poder filtrar el historial por dueño, porque el repositorio exige owner-scoping en todo servicio y `actor_id` quedó `null` por D2. No es FK: borrar el usuario no borra su historial.

**L7** — Evidencia de verificación: RED observado en el motor de diff antes de implementarlo (módulo inexistente) y GREEN después (8 tests); 7 tests de integración en `lib/services/change-log.int.test.ts`; verificación independiente con `gentle-ai-verify` sin bloqueadores y veredicto MET para S1–S8, cuyos 9 probes quedaron como `lib/services/change-log-contract.int.test.ts`; suite completa en verde (106 archivos unitarios / 1296 tests, 26 archivos de integración / 354 tests); `bun run typecheck` limpio. `bun run lint` tiene un error preexistente en `components/tenders/publish-tender-form.tsx:138`, archivo no tocado por esta fase; ningún archivo de este cambio aparece en la salida del linter.

**L8** — Advisory de alcance pendiente de decisión: `saveProductMarkupPercentService` y `saveSaleRowMarkupPercentService` en `lib/services/pricing.ts` escriben `products.markupPercent` y `presentations.markupPercent` sin `recordChanges`. La spec D1 enumeró solo insumos, gastos fijos y productos, por lo que quedaron fuera; son datos ingresados y constituyen un hueco real del historial si se consideran parte de la fase 1.

## 11. Referencias

- [Contexto general del versionamiento](../otros/numora-especificacion-versionamiento.md)
- [Ideas y trabajo diferido](../otros/change-log-ideas-futuras.md)
