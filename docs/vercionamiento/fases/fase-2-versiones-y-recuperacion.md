# Fase 2 — Versiones guardadas: botón, estado y recuperación

**Estado:** borrador de diseño. La decisión estructural D-P2-1 está abierta. No se implementa código ni migraciones hasta cerrarla.
**Propósito:** definir cómo se guarda una versión del negocio con una acción explícita del usuario y cómo se consulta después desde su vista.
**Alcance:** botón «Generar versión», registro de la versión, listado y detalle para el usuario, y el mecanismo de guardado/recuperación. El diff entre versiones y la reconstrucción de puntos arbitrarios quedan fuera de esta fase.

## Resumen

La pregunta que define el diseño no es si el botón existe, sino qué se guarda cuando se aprieta. Hay dos caminos: guardar el estado completo del negocio (snapshot) o guardar solo un marcador del historial y reconstruir el estado al leer. La dirección explorada hasta hoy era la segunda, pero el código actual no la soporta sin trabajo previo: el log no distingue negocios, no tiene orden confiable, cubre pocos escritos y no guarda resultados.

**Recomendación preliminar:** guardar un snapshot por versión junto con los resultados calculados en ese momento y una marca del último cambio registrado. El marcador no se usa para reconstruir en esta fase; queda como puente para una comparación futura.

## 1. Decisiones ya aprobadas que condicionan esta fase

| Decisión | Regla |
| --- | --- |
| Unidad de versión | El estado completo de un negocio, no de un producto aislado (§3.1 del [contexto general](../otros/numora-especificacion-versionamiento.md)). |
| Generación | Manual y explícita; no se crea una versión cada vez que se edita un dato (§3.2). |
| Contenido | Se conservan los valores de los elementos y los resultados calculados que les corresponden (§3.3 y §3.4). |
| Concurrencia | No se genera una versión mientras haya registros de cambios en curso para ese negocio; se exige en servidor, sin encolar (§6). |
| Historial | El registro nace con el primer dato real; no hay backfill (R5 de la [fase 1](fase-1-change-log-especificaciones.md)). |

## 2. Evidencia del repositorio

| Hallazgo | Evidencia | Consecuencia |
| --- | --- | --- |
| `changes` no tiene `businessId` ni una secuencia monotónica; solo `occurredAt` y `changeSetId`. | `lib/db/changes/table.ts:26-46` | Hoy no se puede saber a qué negocio pertenece un cambio ni ordenarlo de forma inequívoca por negocio. |
| El log cubre insumos, gastos del período, productos y líneas de receta. | `lib/services/supplies.ts:74,139,270`; `lib/services/business-cost.ts:167,213,260`; `lib/services/products.ts:257,350,432`; `lib/services/product-ingredients.ts:78-84` | Es una cobertura parcial del estado de un negocio. |
| Presentaciones, markups, datos del negocio y licitaciones no registran cambios. | `lib/services/presentations.ts:199-251,370`; `lib/services/pricing.ts:124-226`; `lib/services/calculations.ts:35-38`; `lib/services/tenders.ts:157-209,509,716` | Una reconstrucción desde el log omitiría esos datos sin avisar. El hueco de markups ya está registrado en la fase 1 (L8). |
| Todos los resultados se recalculan al leer; ninguno se persiste. | `lib/services/pricing.ts:29-32,89-111`; `lib/services/break-even.ts:100-129`; `lib/services/cost-distribution.ts:153-179` | No existe un resultado histórico que consultar: hay que capturarlo al generar la versión. |
| `schemaVersion` de `changes` etiqueta la forma del payload, no la versión de la fórmula. | `lib/db/changes/table.ts:39` | No hay forma de saber con qué regla se obtuvo un resultado antiguo. |
| No existe una función que arme el estado completo del negocio. | Composición actual en `app/(business)/inicio/page.tsx:23-37`; bloques en `lib/services/supplies.ts:38`, `lib/services/products.ts:135-188`, `lib/services/business-cost.ts:106-139`, `lib/services/presentations.ts:253,376`, `lib/services/sale-rows.ts:102-190` | Tanto el snapshot como la reconstrucción necesitan un agregador nuevo; la diferencia es qué se hace con él. |
| Un usuario puede tener varios negocios y no hay un resolver único de «negocio actual». | `lib/services/calculations.ts:16-38`; `lib/services/supplies.ts:288-299`; `lib/services/business-cost.ts:71-82` | Una versión debe apuntar a un `businessId` explícito; no alcanza con el `userId`. |
| `supplies` está keyado por `userId`, no por `businessId`. | `lib/db/supplies/table.ts:25-48` | El límite del «negocio» no coincide con el límite de todos sus datos. |
| No hay tabla ni pantalla de versiones. | Sin `pgTable` de versión en `lib/db/`; único historial genérico en `lib/db/changes/table.ts:23-47` | Toda la persistencia y la UI de esta fase son nuevas. |

## 3. D-P2-1 — ABIERTA: qué se guarda cuando se genera una versión

| Opción | Mecanismo | Requiere | A favor | En contra |
| --- | --- | --- | --- | --- |
| **A. Snapshot completo** | Una fila de versión con el estado del negocio capturado ahora, los resultados calculados ahora y una etiqueta de versión de cálculo. | Un agregador que lea el estado; una tabla `versions`; calcular al guardar. | Lectura directa y O(1). Consistente por construcción. No depende de que el log esté completo. Los resultados quedan congelados junto a los valores. | Duplica datos por versión. Si aparece una entidad nueva y el agregador no se actualiza, el snapshot queda incompleto. Comparar dos versiones exige un diff explícito. |
| **B. Cambios + reconstrucción** | Una fila de versión con un marcador que indica hasta dónde se aplica el historial; el estado se arma al leer. | Agregar `businessId` y secuencia a `changes`; cablear **todos** los escritos de negocio; motor de replay; versión de fórmula; definir baseline. | No duplica estado. Permite reconstruir cualquier punto, no solo los guardados. El diff entre dos estados reconstruidos sale casi gratis. | Hoy no es viable sin trabajo previo grande. Un camino de escritura sin log produce una versión silenciosamente incompleta. El replay tiene que sobrevivir a renombres de columnas y cambios de payload con el tiempo. |
| **C. Híbrida (recomendación preliminar)** | Snapshot como payload de la versión + marcador del último `change_set_id` para auditoría y comparación futura. | Lo mismo que A, más guardar el marcador. | Lectura directa y consistente; deja abierta la reconstrucción y el diff para cuando el log esté completo. | Mismo costo de almacenamiento que A. El marcador no permite reconstruir hoy; es información para después. |

**Por qué la recomendación es C y no B:** para que B funcione primero habría que agregar `businessId` y orden a `changes`, cubrir presentaciones, markups, datos del negocio y licitaciones, crear un motor de replay y definir la versión de la fórmula. Ninguna de esas piezas existe hoy. Con C se puede mostrar una versión correcta apenas se arma el agregador de estado, y el cambio posterior a B no desperdicia el trabajo: el marcador ya quedó guardado.

Esto no cierra la decisión. Si se prefiere B, es una decisión de alcance aceptar ese trabajo previo antes del botón.

## 4. Otras decisiones igual de importantes

Estas no son secundarias: cualquiera de ellas puede dejar una versión incompleta o engañosa aunque D-P2-1 esté bien resuelta.

- **D-P2-2 — Identidad del negocio.** Hay varios negocios por usuario y tres resolvers distintos de «el por defecto», sin un flag de activo. Además, los insumos se keyan por `userId`. Hay que decidir a qué negocio apunta el botón, qué se muestra en la lista y si los insumos compartidos entran en todas las versiones.
- **D-P2-3 — Resultados y versión de cálculo.** Precios, reparto de indirectos y equilibrio se recalculan al leer y no se guardan; `schemaVersion` no identifica la fórmula. Hay que decidir qué resultados se capturan al generar la versión y con qué etiqueta de regla, porque recalcular con la fórmula actual borraría el resultado histórico.
- **D-P2-4 — Consistencia y concurrencia.** Ya está aprobado que no se genera una versión mientras haya un registro en curso, que se exige en servidor y que no hay cola. Falta elegir el mecanismo (por ejemplo un lock por negocio dentro de la transacción) y cómo se comporta el botón mientras tanto. Si se elige B, además hace falta un orden monotónico; con A/C no, pero el lock sigue siendo necesario para no capturar un estado a medias.

## 5. Diseño preliminar del botón y la vista (bloqueado por D-P2-1)

1. **Escritura:** una Server Action llama a un servicio con `userId` y `businessId` explícitos. El servicio toma un lock por negocio, arma el estado, calcula los resultados y escribe la versión en una sola transacción.
2. **Listado:** versiones del negocio con número, fecha de creación y etiqueta de cálculo. Sin botón de comparación en esta fase.
3. **Detalle:** valores capturados y resultados tal como se guardaron, no recalculados al mostrar.
4. **Reglas del botón:** generate manual; sin regeneración automática; sin encolado; sin reintento automático.

## 6. Fuera de alcance

- Diff entre dos versiones y comparación de resultados.
- Reconstrucción de puntos del historial que no tengan versión guardada.
- Cola de generación, reintentos automáticos o snapshots periódicos.
- Event Sourcing o cambio de las tablas de negocio a proyecciones.
- Versionamiento completo de fórmulas de cálculo.
- Licitaciones, salvo que D-P2-2 las declare parte del negocio a versionar.

## 7. Criterios de aceptación (sin cerrar hasta resolver D-P2-1 a D-P2-4)

- [ ] D-P2-1, D-P2-2, D-P2-3 y D-P2-4 cerradas y registradas con fecha.
- [ ] Generar versión es una acción explícita; editar datos no genera versiones.
- [ ] La versión queda ligada a un `businessId` explícito y visible al usuario.
- [ ] La vista muestra valores y resultados tal como se capturaron, sin recalcularlos.
- [ ] No se puede generar una versión mientras haya una escritura en curso para ese negocio, verificado en servidor.
- [ ] Tests de integración del servicio con base real y E2E del botón y del listado.

## 8. Log

**L1** — «vamos de nuevo con la discucion del snapshot y crea la fase 2 para implementar esto del boton de guardar, crear vista de las verciones guardadas, pero vamos a discutir sobre el tema de guardar snapshot completa o si solo guardar los cambios y recontruir la vercion solicitada para mostrar la vercion guardada, por que creo que es lo mas importante para definir el diseño del sistema de guardado y recuperacion de una vercion, no se si hya algo mas asi de importante»

**L2** — Se crea esta especificación con la decisión estructural abierta. El usuario quiere discutir primero snapshot contra reconstrucción antes de implementar; el documento registra la evidencia que hace falta para decidir, no una decisión tomada.

**L3** — Handoff de `gentle-ai-explore`: `changes` no tiene `businessId` ni secuencia; la cobertura del log es parcial; los resultados se recalculan y no se persisten; no hay agregador de estado del negocio; un usuario puede tener varios negocios y los resolvers por defecto no coinciden. Ver sección 2 con evidencia por archivo y línea.

## 9. Referencias

- [Fase 1 — change log](fase-1-change-log-especificaciones.md)
- [Contexto general del versionamiento](../otros/numora-especificacion-versionamiento.md)
- [Ideas y trabajo diferido](../otros/change-log-ideas-futuras.md)
