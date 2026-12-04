# Fase 2 — Versiones guardadas: botón, estado y recuperación

**Estado:** implementada. Las cinco decisiones están cerradas (30/11/2026) y el código está en `main`: `lib/services/change-log.ts`, `lib/services/reconstruct-business-state.ts`, `lib/services/versions.ts`, `lib/services/version-results.ts` y `app/(business)/versiones/`.
**Propósito:** definir cómo se guarda una versión del negocio con una acción explícita y cómo se consulta después desde la vista del usuario.
**Alcance:** solo lo relacionado al cálculo de costos —insumos, productos y su receta, presentaciones y packaging, gastos del período y márgenes. Licitaciones y proveedores quedan fuera: son un sistema aparte que se alimenta de los insumos, no se versiona acá.

## Resumen

La decisión estructural es **registrar cambios y reconstruir la versión al leer**, no guardar una fotografía completa por versión. Es el camino más complejo de los dos, pero es el que escala: el historial crece con lo que cambia, no con la cantidad de versiones, y permite consultar cualquier punto y comparar estados sin duplicar el negocio en cada guardado. Los snapshots físicos quedan como optimización futura, para cuando el costo de reconstruir lo justifique.

Los resultados calculados **no se congelan**: se recalculan al mostrar la versión. Se acepta que, si cambia una fórmula, los números de una versión antigua cambien; la versión del cálculo se ocupará en otra etapa.

## 1. Decisiones vigentes que condicionan esta fase

| Decisión | Regla |
| --- | --- |
| Unidad de versión | El estado completo de lo que interviene en el cálculo de costos, no un producto aislado. Licitaciones y proveedores no entran (29/11/2026). |
| Generación | Manual y explícita; editar un dato no genera una versión. |
| Contenido | Se registra **todo dato que ingresa el usuario**; no se registran los valores calculados, que se recalculan al consultar. Se acepta el cambio de resultados si cambia la fórmula (29/11/2026). Esto ajusta §3.3 y §3.4 del [contexto general](../otros/numora-especificacion-versionamiento.md) para esta fase. |
| Negocio | De momento un usuario tiene un solo negocio: el único alta en producción es `getOrCreateDefaultBusiness` (`lib/services/calculations.ts:21-40`). Igual se guarda `businessId` explícito para no quedar atado. |
| Concurrencia | No se genera una versión mientras haya un registro de cambios en curso; se exige en servidor y sin encolar (§6 del contexto general). Se implementa con un lock por negocio dentro de la transacción: si hay escritura en curso, se rechaza (30/11/2026). |
| Historial | Empieza con el primer dato real; no hay backfill (R5 de la [fase 1](fase-1-change-log-especificaciones.md)). |

## 2. Evidencia del repositorio

| Hallazgo | Evidencia | Consecuencia |
| --- | --- | --- |
| `changes` no tiene `businessId` ni secuencia monotónica; solo `occurredAt` y `changeSetId`. | `lib/db/changes/table.ts:26-46` | Hay que agregar ambos para saber qué cambios forman un negocio y en qué orden. |
| El log cubre insumos, gastos del período, productos y líneas de receta. | `lib/services/supplies.ts:74,139,270`; `lib/services/business-cost.ts:167,213,260`; `lib/services/products.ts:257,350,432`; `lib/services/product-ingredients.ts:78-84` | Esta es la base sobre la que reconstruir. |
| Faltan escritos de cálculo en el log: presentaciones, packaging y los tres markups. | `lib/services/presentations.ts:199-251,370`; `lib/services/pricing.ts:124-226` | Sin esos registros, una versión reconstruida omitiría presentaciones o márgenes. El hueco de markups ya estaba en la fase 1 (L8). |
| El markup por defecto del negocio se edita en la pantalla Precios, pero no registra cambios. | `components/pricing/pricing-screen.tsx:285`; `app/(business)/precios/actions.ts:23`; `lib/services/pricing.ts:124-142` | Cambia el precio sugerido de todos los productos sin recargo propio y no deja rastro en el log. D-P2-5 decide si se registra. |
| Todos los resultados se recalculan al leer; ninguno se persiste. | `lib/services/pricing.ts:29-32,89-111`; `lib/services/break-even.ts:100-129`; `lib/services/cost-distribution.ts:153-179` | Como se acepta el cambio de resultados, no hace falta una tabla de resultados ni una versión de fórmula en esta fase. |
| No existe una función que arme el estado completo del negocio. | Composición actual en `app/(business)/inicio/page.tsx:23-37`; bloques en `lib/services/supplies.ts:38`, `lib/services/products.ts:135-188`, `lib/services/business-cost.ts:106-139`, `lib/services/presentations.ts:253,376`, `lib/services/sale-rows.ts:102-190` | Hace falta un agregador que reconstruya el estado a partir del log. |
| No hay tabla ni pantalla de versiones. | Sin `pgTable` de versión en `lib/db/`; único historial genérico en `lib/db/changes/table.ts:23-47` | Toda la persistencia y la UI son nuevas. |

## 3. D-P2-1 — CERRADA el 29/11/2026: registrar cambios y reconstruir

Se descarta el snapshot completo como mecanismo principal. El snapshot duplica el estado en cada versión; con reconstrucción el costo crece con los cambios, no con las versiones, y comparar dos momentos es aplicar el mismo mecanismo dos veces. La contra es real —hay que construir el log completo y el motor de replay— y es el precio que se acepta a cambio de escalar.

| Pieza | Qué resuelve | Estado |
| --- | --- | --- |
| `businessId` y secuencia monotónica en `changes` | Saber qué cambios pertenecen al negocio y en qué orden; hoy solo hay timestamps. | Hecho: `lib/db/changes/table.ts`, con índice `(business_id, sequence)` para el replay |
| Cobertura de presentaciones, packaging y markups | Que la versión reconstruida no omita datos del cálculo. | Hecho: `lib/services/presentations.ts`, `lib/services/pricing.ts` y el borrado de producto en `lib/services/products.ts` |
| Baseline y motor de replay | Partir del primer dato real y aplicar cambios hasta el marcador de la versión. | Hecho: `lib/services/reconstruct-business-state.ts` |
| Tabla `versions` con marcador | Identificar hasta qué punto del historial representa cada versión. | Hecho: `lib/db/versions/table.ts` |
| Botón, listado y detalle | Generar y consultar versiones desde la vista del usuario. | Hecho: `app/(business)/versiones/` y `components/versions/` |
| Snapshots como checkpoints | Guardar un estado completo de vez en cuando para reconstruir desde ahí en adelante, en vez de desde el primer cambio. | Diferido: solo si la medición de costo de lectura lo justifica |

### 3.1 Qué significan los dos riesgos de la reconstrucción

**Un camino sin log produce una versión incompleta sin avisar.** Ejemplo concreto: el usuario cambia el markup de un producto en la pantalla de precios. Ese escrito pasa por `lib/services/pricing.ts` y hoy no llama a `recordChanges`. Si después guarda una versión y se reconstruye hasta ese punto, el replay aplica los cambios que sí están —por ejemplo el precio del insumo— pero no el markup: la versión muestra el markup viejo. No hay error, no hay fila faltante en la lista, la versión simplemente está mal. Por eso hay que cablear primero los escritos de cálculo que faltan.

**El replay debe sobrevivir a cambios de esquema.** Ejemplo concreto: hoy se registra `quantity` como texto (`"500"`). Si en otro momento ese campo pasa a llamarse `amount`, o cambia la unidad con la que se interpreta, las filas viejas siguen diciendo `quantity` con el significado de antes. La función que reconstruye tiene que saber interpretar cada formato histórico —para eso existe `schemaVersion` en `changes`, hoy siempre en 1— o migrar esas filas. Si no, una versión de hace meses se reconstruye con valores equivocados o directamente falla. Se acepta el riesgo con una regla explícita: el intérprete de cada formato se conserva mientras existan versiones que lo usen.

## 4. Decisiones restantes

- **D-P2-4 — CERRADA el 30/11/2026: lock por negocio.** No se genera una versión mientras haya registros en curso; se exige en servidor, sin cola y sin reintentos. Mecanismo: un lock por negocio dentro de la transacción que genera la versión. Si hay una escritura en curso, la acción se rechaza y el botón lo indica; no se espera ni se encola. Ejemplo que motivó la decisión: el usuario cambia el precio de un insumo; la transacción escribe el nuevo precio y su fila de `changes`, y en ese instante llega el botón «Generar versión». Sin el lock, el marcador podría caer a mitad de camino y la versión quedar con el precio nuevo pero sin su registro —o con un campo cambiado y el otro no—.
- **D-P2-5 — CERRADA el 30/11/2026: se registra el markup ingresado.** `default_markup_percent` es un dato que el usuario carga en la pantalla Precios (`components/pricing/pricing-screen.tsx:285`), así que se cablea en `saveDefaultMarkupPercentService`. Lo calculado —precio, ganancia y margen— no se registra: se recalcula al leer. Regla general: entra al historial todo dato ingresado, no un resultado derivado.

## 5. Diseño preliminar del botón y la vista

1. **Escritura:** una Server Action llama a un servicio con `userId` y `businessId` explícitos. Bajo lock por negocio, lee el último punto consistente del historial y graba una fila de versión con su marcador.
2. **Lectura:** el servicio reconstruye el estado hasta ese marcador y calcula los resultados con la lógica actual.
3. **Listado:** versiones del negocio con número, fecha y estado; sin comparación en esta fase.
4. **Detalle:** valores reconstruidos y resultados calculados al mostrar, con la aclaración de que los resultados pueden diferir de los que se vieron al guardar.
5. **Reglas del botón:** generación manual, sin regeneración automática, sin encolado y sin reintento automático.

## 6. Fuera de alcance

- Licitaciones, proveedores, ofertas, órdenes de compra y borradores de licitación.
- Versionamiento del cálculo o congelamiento de resultados históricos.
- Cola de generación, reintentos automáticos y snapshots periódicos.
- Event Sourcing: las tablas de negocio siguen siendo la fuente de verdad.
- Diff y comparación entre versiones; reconstrucción de puntos sin versión guardada.

## 7. Criterios de aceptación

- [x] Decisiones D-P2-1 a D-P2-5 cerradas y registradas con fecha.
- [x] `changes` tiene `businessId` y un orden monotónico por negocio.
- [x] Todo escrito de cálculo —insumos, productos, receta, presentaciones, packaging, gastos y markups— registra cambios.
- [x] Existe un motor de replay con intérprete por `schemaVersion` y un baseline definido.
- [x] Generar versión es una acción explícita y queda ligada a un marcador consistente.
- [x] No se puede generar una versión mientras haya una escritura en curso para ese negocio, verificado en servidor.
- [x] La vista muestra valores reconstruidos y resultados calculados al leer.
- [x] Tests de integración del replay y del servicio con base real, y E2E del botón y del listado.

### 7.1 Límites conocidos

- **El lock rechaza solo durante el registro.** `recordChanges` toma el lock cuando registra, que suele ser la última escritura del guardado. Una versión pedida antes de ese punto no se rechaza: marca el estado anterior al guardado. Es consistente, porque la versión se reconstruye desde el log y no desde las tablas.
- **Lo cargado antes del historial no aparece.** El baseline es vacío (R5). Las pantallas de versiones lo avisan.
- **Un `schemaVersion` desconocido hace fallar la lectura.** `interpret` lanza un error en vez de reconstruir con valores equivocados. Antes de escribir filas con `schemaVersion: 2` hay que agregar su intérprete.

## 8. Log

**L1** — «vamos de nuevo con la discucion del snapshot y crea la fase 2 para implementar esto del boton de guardar, crear vista de las verciones guardadas, pero vamos a discutir sobre el tema de guardar snapshot completa o si solo guardar los cambios y recontruir la vercion solicitada para mostrar la vercion guardada, por que creo que es lo mas importante para definir el diseño del sistema de guardado y recuperacion de una vercion, no se si hya algo mas asi de importante»

**L2** — Se creó la especificación con la decisión abierta y el mapa de evidencia del repositorio.

**L3** — Handoff de `gentle-ai-explore`: `changes` no tiene `businessId` ni secuencia; la cobertura del log es parcial; los resultados se recalculan y no se persisten; no hay agregador de estado del negocio; un usuario puede tener varios negocios en el esquema.

**L4** (29/11/2026) — «la seccion de licitaciones no tendra vercionamiento, eso es aparte, licitaciones solo se alimenta de los datos de los insumos del emprendedor, solo se verciona todo lo relacionado al calculo de costos»

**L5** (29/11/2026) — «no me quiero ir por lo mas simple, quiero or por lo que me permita escalar a futuro o que me de eficiencia a cambio de complegidad»

**L6** (29/11/2026) — «no entendi esto Hoy un camino sin log produce una versión incompleta sin avisar, y el replay debe sobrevivir a cambios de esquema». Se explicó con ejemplos en la sección 3.1.

**L7** (29/11/2026) — «1- de momento solo existe un negocio por ususario, no puede crear mas de un negocio». Verificado: el único alta en producción es `getOrCreateDefaultBusiness`. El esquema no impide varios, pero la regla vigente para esta fase es uno solo.

**L8** (29/11/2026) — «2- de momento no me importa que cambie el calculo y por ende qeu cambie el resultado de otra vercion, luego me puedo ocupar de verciona el calculo». Por eso no se guardan resultados ni versión de fórmula en esta fase.

**L9** (29/11/2026) — «3- no entendi del todo», en referencia a la concurrencia. Se explicó en D-P2-4.

**L10** (30/11/2026) — «si dale esa ultima pregunta si la apruevo pero que quiere decir esta frase / Los snapshots quedan diferidos como checkpoints de lectura, con medición previa — como decía tu propia nota». Se aprobó D-P2-4: lock por negocio que rechaza la generación si hay una escritura en curso, sin esperar ni encolar. Se aclaró que un checkpoint es un estado completo guardado de vez en cuando para no reconstruir desde el primer cambio, y que «con medición previa» significa no agregarlo hasta medir el costo real de reconstruir, según la nota del usuario en [ideas futuras](../otros/change-log-ideas-futuras.md#2-medición-para-decidir-snapshots-después).

**L11** (30/11/2026) — Corrección por verificación: se había escrito que el markup por defecto del negocio no tenía pantalla de edición. Es incorrecto: se edita desde la pantalla Precios (`components/pricing/pricing-screen.tsx:285`) a través de `saveDefaultMarkupPercentService`. Esto refuerza D-P2-5: el recargo sí cambia con el uso normal y hoy no se registra.

**L12** (30/11/2026) — «osea si es el dato que ingresa el usuario, si, los que se calculan no, por se se peuden recalcular». Se cerró D-P2-5: entra al historial todo dato ingresado, incluidos los tres markups; no entran precio, ganancia ni margen, que se derivan en cada lectura. Con esto quedan cerradas las cinco decisiones de diseño de la fase 2.

**L13** (04/12/2026) — Code review del flujo sobre `main`. Se corrigió que borrar un producto no registraba el borrado de sus presentaciones y packaging (la versión los mostraba como huérfanos), se agregó el índice `(business_id, sequence)` en `changes`, se aclaró en pantalla que las versiones solo incluyen lo registrado y se documentaron los límites del §7.1.

## 9. Referencias

- [Fase 1 — change log](fase-1-change-log-especificaciones.md)
- [Contexto general del versionamiento](../otros/numora-especificacion-versionamiento.md)
- [Ideas y trabajo diferido](../otros/change-log-ideas-futuras.md)
