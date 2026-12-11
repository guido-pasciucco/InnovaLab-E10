# Reglas de negocio — Cálculo de costos

Documento de reglas de negocio del módulo de cálculo de costos. Describe **qué** debe hacer el sistema y **por qué**, sin especificar cómo se ve ni cómo está implementado. Sirve como brief para diseñar la experiencia: las vistas deben comunicar estas reglas, no inventar otras.

Alcance: costos, precios y punto de equilibrio de productos físicos. **No** cubre licitaciones, funciones de IA ni ninguna otra funcionalidad del producto.

---

## 1. Qué es el sistema

- Calculadora de costos para **emprendimientos que fabrican productos físicos** (alimentos, indumentaria, artesanías, cosmética, mobiliario, etc.). No calcula servicios.
- Moneda única: **ARS**. Período de trabajo único: **el mes**. No hay vista anual ni selector de mes: el sistema trabaja siempre sobre el mes en curso.
- No es un sistema contable, de facturación, de inventario ni de impuestos. Es una herramienta de apoyo: no reemplaza asesoramiento contable ni impositivo.
- **Principio de transparencia:** todo precio o resultado sugerido debe poder explicarse a partir de los datos cargados y las fórmulas usadas. Ningún número aparece sin su origen.

## 2. Conceptos del dominio

| Concepto | Qué es |
| --- | --- |
| **Negocio** | La empresa del usuario. Todo el catálogo (insumos, productos, gastos) es del negocio y es privado de cada usuario. |
| **Insumo** | Materia prima o componente que se consume en la producción (ej.: harina, hierro, tela). Tiene precio de compra, cantidad y unidad. |
| **Packaging** | Material de empaque (cajas, bolsas, etiquetas). Vive en el mismo catálogo que los insumos pero es un tipo distinto: no entra en la receta, entra en la presentación. |
| **Producto** | Algo que el negocio fabrica y vende. Tiene nombre, una receta y un rendimiento. |
| **Receta** | Lista de renglones: cada renglón es un insumo del catálogo + cantidad usada + unidad. Un producto puede existir sin receta; en ese caso no tiene costo variable. |
| **Rendimiento** | Cuántas unidades vendibles se obtienen de una ejecución completa de la receta. Es un solo valor para toda la receta. Debe ser un entero mayor que cero. |
| **Presentación** | La forma concreta en que se vende un producto ("una unidad", "caja x6", "pack x12"). Es la **unidad de costeo**: todos los resultados se expresan por presentación, no por unidad de medida de insumo. Todo producto tiene al menos una (#340): al crearlo se genera la `Unidad` y no se puede borrar la última. |
| **Capacidad mensual** | Cuántas **presentaciones** de ese producto el negocio planea fabricar en el mes. Es la "producción planeada", no producción real. Vive **solo en la presentación** (#340), no en el producto. Entero ≥ 0; vacía o 0 significa "no cargada". |
| **Gasto del período** | Costo fijo e indirecto del mes (alquiler, servicios, sueldos, trabajo propio del emprendedor). Se carga una sola vez por negocio, no por producto. |
| **Costo variable unitario (CVU)** | Lo que cuesta fabricar una unidad de venta, considerando solo insumos y packaging. Excluye los gastos del período. |
| **Costo total unitario** | CVU + la porción de gastos del mes que le toca absorber a esa unidad. |
| **Recargo** | Porcentaje que el usuario carga sobre el costo total para llegar al precio sugerido. No es un margen: es un markup. |
| **Margen real** | Lo que efectivamente se gana sobre el precio de venta: (precio − costo total) ÷ precio. Se informa aparte del recargo porque son números distintos. |
| **Contribución** | Precio de venta − costo variable unitario. Es lo que cada unidad vendida deja para cubrir los gastos fijos. |
| **Punto de equilibrio** | Cuánto hay que vender (en unidades y en pesos) para que las contribuciones cubran exactamente los gastos del mes. |
| **Versión (foto)** | Captura manual del estado completo del negocio en un momento dado, con número correlativo. Los datos quedan congelados; los resultados de una versión se recalculan con la lógica vigente al momento de leerla. |

## 3. Unidades de medida

- Catálogo cerrado de **11 unidades en 4 familias**, cada una con su unidad base y factor de conversión:

| Familia | Unidad base | Unidades y equivalencias |
| --- | --- | --- |
| Masa | `g` | `g` (×1), `kg` (×1000) |
| Volumen | `ml` | `ml` (×1), `L` (×1000) |
| Longitud | `mm` | `mm` (×1), `cm` (×10), `m` (×1000) |
| Conteo | `unidad` | `unidad` (×1), `par` (×2), `media docena` (×6), `docena` (×12) |

- La conversión es **automática dentro de la misma familia**: `1,5 kg` son `1500 g`; `2 docenas` son `24 unidades`.
- **Regla dura:** no se puede mezclar familias. Usar una unidad de volumen para un insumo de masa (o viceversa) es un error de validación, no un cálculo aproximado.
- La unidad de compra de un insumo y la unidad de una línea de receta/packaging se eligen del catálogo; nunca son texto libre. El catálogo es extensible: agregar una unidad con su equivalencia no migra datos.
- Quedan fuera a propósito: superficie, tiempo y unidades de envase.

## 4. Insumos y packaging

Cada ítem del catálogo tiene:

- **Nombre** (obligatorio).
- **Precio de compra**: el importe total de lo comprado, en ARS. No puede ser negativo; admite hasta 2 decimales.
- **Cantidad de compra**: cuánto trae esa compra, en la unidad declarada. Debe ser mayor que cero; admite hasta 4 decimales.
- **Unidad de compra**: del catálogo de unidades.
- **Tipo**: `insumo` o `packaging`. La diferencia es funcional: los insumos van a recetas, los packaging a presentaciones.

Reglas derivadas:

- El **costo unitario del ítem** es `precio de compra ÷ cantidad de compra`, expresado en la unidad base de su familia. Se deriva siempre; nunca se guarda ni se carga a mano.
- **Precio único compartido:** el precio del insumo se carga una vez en el catálogo y todas las recetas y presentaciones del negocio lo consumen. Cambiar el precio actualiza todos los cálculos futuros; nunca reescribe resultados históricos.
- **Borrado protegido:** un insumo no se puede borrar mientras una receta viva lo use; un packaging no se puede borrar ni cambiar de familia de unidad mientras una presentación viva lo use. Primero hay que quitar la referencia. Las fotos históricas conservan su propia copia de los datos, así que el borrado no las afecta.
- Los datos son **por negocio y privados**: un usuario nunca ve ni modifica el catálogo de otro.

## 5. Productos, recetas y presentaciones

### Producto

- Nombre obligatorio. Un producto puede guardarse **sin receta**: simplemente no tiene costo variable hasta que se la cargue.
- **Rendimiento**: entero > 0, un solo valor para toda la receta. Todas las cantidades de la receta se cargan para ese rendimiento ("con esta receta obtengo N unidades").
- **Capacidad mensual**: opcional, entero ≥ 0. Vacía y 0 significan lo mismo: "todavía no lo definí". No es producción real ni un plan separado: es la respuesta a "¿cuántas pensás fabricar este mes?". **Desde #340 no es un dato del producto**: se carga en cada presentación, y el producto no tiene campo de capacidad.

### Receta

- Cada renglón = insumo del catálogo + cantidad usada (> 0, hasta 4 decimales) + unidad del catálogo.
- La unidad del renglón debe ser **de la misma familia** que la unidad de compra del insumo.
- **No puede haber dos renglones con el mismo insumo** en una misma receta.
- La receta puede estar vacía o incompleta: el producto se guarda igual y su costo se reporta como "no disponible", nunca como cero.

### Presentaciones

- Nombre obligatorio y **único dentro del producto**.
- **Unidades por presentación**: entero > 0 (ej.: "caja x6" = 6). No se admiten fracciones.
- **Packaging opcional**: lista de ítems del catálogo tipo packaging, cada uno con cantidad (> 0) y unidad de la misma familia del packaging. Un mismo packaging no puede repetirse dentro de una presentación.
- Cada presentación tiene **su propia capacidad mensual** y **su propio recargo** (ver §7 y §8).
- **Regla de capacidad (#340):** la capacidad y el recargo se cargan **por presentación** y es lo único que participa en costos, precios y equilibrio. Todo producto tiene al menos una presentación (se genera `Unidad` al crearlo), así que no hay fila de producto suelta. Si aun así un producto quedara sin presentaciones, se saltea del cálculo con un aviso en pantalla, nunca rompe la pantalla.
- En las vistas de costo, precio y equilibrio **cada presentación es una fila independiente** ("Producto · Caja x6").

## 6. Cálculo del costo variable

```text
costo de un renglón = precio de compra del insumo ÷ cantidad de compra × cantidad usada
gasto de la receta   = Σ costo de los renglones          (para el rendimiento declarado)
CVU                  = gasto de la receta ÷ rendimiento   (por 1 unidad de producto)
costo de la presentación = gasto de la receta × unidades de la presentación ÷ rendimiento
                        + Σ costo del packaging de la presentación
```

Reglas:

- **El packaging no se divide por el rendimiento**: se suma entero a la presentación que lo usa. El costo del producto en sí ("una unidad") nunca incluye packaging.
- Las conversiones de unidad ocurren dentro de la familia antes de calcular; nunca se mezclan familias.
- El motor trabaja con **valores exactos** (fracciones), sin redondeos intermedios. Las cantidades físicas conservan la precisión cargada: `1,275 kg` no se convierte en `1,28 kg` para calcular.
- **Redondeo único al salir:** los importes se redondean a 2 decimales, mitad hacia arriba, recién cuando se muestran o se guardan. Los porcentajes de participación usan 4 decimales; las unidades de equilibrio usan 4 decimales.
- **Conciliación de redondeo:** cuando una presentación suma varios ítems de packaging o partes (producto + packaging), el sistema distribuye la diferencia de redondeo de modo que **las partes siempre sumen el total mostrado**. Nunca queda un centavo sin explicar.
- **Nada se muestra como `$0` cuando no se puede calcular.** Si falta la receta, el rendimiento, un precio de insumo o hay una unidad incompatible, el resultado es "No disponible" con el motivo y la forma de corregirlo. Un cero inventado es peor que un vacío honesto.
- Si un producto no tiene receta, no tiene CVU; si tiene presentaciones, cada una puede tener su propio estado de "disponible / no disponible" según su packaging.

## 7. Gastos del período

- Son los costos **fijos e indirectos** del mes: alquiler, servicios, sueldos, y también **el trabajo propio del emprendedor** (se carga como un gasto más, ej. "Mi sueldo", sin tratamiento especial ni carga por horas).
- Se cargan **una vez para todo el negocio**, no por producto. Un alquiler de $120.000 cuenta $120.000 una sola vez y luego se reparte.
- Cada gasto tiene **concepto** e **importe del mes**. Se permiten **líneas repetidas con el mismo concepto**; el total del mes es la suma de todas.
- El sistema fija que todo gasto del período es **fijo e indirecto**: el usuario no puede declararlo variable ni directo desde esta pantalla.
- **No hay gastos directos por producto** en esta versión (ej. "la harina de este producto"). Todo lo cargado se trata como indirecto. Si se quisieran, haría falta medir uso o tiempo por producto: decisión pendiente, no regla vigente.
- El período es **el mes actual** (zona horaria Argentina). No hay selector de mes ni vista anual.
- Los gastos del período **no prorratean por sí mismos ni calculan precio**: son insumo de las etapas siguientes.

## 8. Reparto de gastos indirectos (prorrateo)

Regla vigente: reparto **por capacidad mensual**.

```text
participación del producto = capacidad del producto ÷ Σ capacidades de todos los productos
costo indirecto por unidad  = total de gastos del mes ÷ Σ capacidades   (igual para todos)
costo total unitario        = CVU + costo indirecto por unidad
```

- Solo participan las filas de venta con **capacidad > 0**. Las de capacidad 0 o vacía quedan fuera del reparto y se informan como pendientes.
- La capacidad es la **producción planeada del mes**, no producción real (ese dato no existe en el sistema). Si la producción real se desvía, la foto del cierre congela lo que se calculó.
- Un producto sin CVU **absorbe igual su parte de los gastos** (su `fixedShare` existe), pero su **costo total unitario se reporta como "No disponible"**, nunca como $0.
- Sin gastos del período o sin ninguna capacidad > 0, no hay costo total que mostrar: el sistema informa el estado vacío correspondiente.
- El gasto indirecto unitario es **idéntico para todos los productos** porque todos absorben en proporción a su capacidad. Es contraintuitivo pero es la regla acordada.
- Criterios alternativos de reparto (por horas, por ventas, porcentajes manuales por tipo de gasto) están **descartados como regla vigente**: hoy los indirectos son un solo total repartido por capacidad. La "importancia de cada gasto" sigue siendo una pregunta abierta.

## 9. Precio sugerido y margen

```text
precio sugerido = costo total unitario × (1 + recargo)
ganancia        = precio sugerido − costo total unitario
margen real     = ganancia ÷ precio sugerido
```

- El usuario carga un **recargo** (markup), no un margen. El margen real se calcula y se informa aparte: con costo $7.000 y recargo 30 %, el precio es $9.100 y el margen real es 23,08 %.
- **Recargo por defecto del negocio + override por fila:** existe un recargo por defecto que aplica a todas las filas de venta. Cada fila (una presentación) puede tener un recargo propio que lo pisa; puede volver al del negocio borrando el propio. Motivo: cada producto compite en un mercado distinto.
- Solo se guarda el **porcentaje** del recargo. El precio, la ganancia y el margen real **no se guardan**: se derivan en cada lectura del costo total vigente. Cambiar el precio de un insumo, un packaging, una capacidad o un gasto del mes cambia el precio sugerido sin guardar nada más.
- Reglas del recargo: número > 0 (cero o negativo dejaría el precio igual o por debajo del costo y se rechaza), hasta **1000 %**, hasta 2 decimales.
- Filas sin costo total o sin recargo aplicable muestran "No disponible" con el motivo, nunca un precio inventado.
- **El precio sugerido no incluye comisiones por venta ni impuestos** — la herramienta lo declara explícitamente ("sin costos de venta") para que nadie crea que el precio ya los incluye.

## 10. Punto de equilibrio

El equilibrio responde: ¿cuánto hay que vender para que las contribuciones cubran los gastos del mes?

```text
mezcla del producto      = capacidad del producto ÷ Σ capacidades
contribución por unidad  = precio sugerido − CVU        (usa el costo variable, NO el total)
contribución ponderada   = Σ (mezcla × contribución)
unidades de equilibrio   = gastos del mes ÷ contribución ponderada
cuota por producto       = unidades de equilibrio × mezcla
unidades enteras         = cuota redondeada hacia arriba   (no se vende una fracción)
equilibrio en pesos      = Σ (cuota × precio sugerido)
prueba de cierre         = Σ (cuota exacta × contribución) = gastos del mes
margen real              = (precio − costo total unitario) ÷ precio
```

- La **contribución usa el CVU, no el costo total**: los gastos fijos son justamente lo que las contribuciones tienen que cubrir.
- Los productos con **capacidad 0 quedan excluidos** de la mezcla y se informan como tales; el resto se calcula igual.
- Si un producto tiene precio ≤ CVU, su contribución es cero o negativa: **se marca como "a revisar" pero sigue dentro de la mezcla**. Si la contribución ponderada total es ≤ 0, **no existe punto de equilibrio alcanzable** y el sistema lo dice en lugar de mostrar un número.
- Las **cuotas se muestran en unidades enteras redondeadas hacia arriba** (no se venden fracciones), pero el valor exacto y la prueba de cierre se calculan con los valores sin redondear.
- **Prueba de cierre visible:** la suma de (cuota × contribución) debe igualar los gastos del mes. Es la evidencia de que el número es correcto.
- La vista de equilibrio es **de solo lectura**: deriva todo del catálogo, los gastos y los precios vigentes; no guarda resultados.
- Gráfico de equilibrio: el eje horizontal son **ventas en pesos de la mezcla** (las unidades de productos distintos no se pueden sumar entre sí; los pesos sí). Muestra ingresos, costos totales y gastos fijos, con el cruce marcado como "Equilibrio". Rango: de 0 al mayor entre la venta a capacidad plena y 1,5 veces el equilibrio en pesos.
- Sin costos de venta: el precio no incluye comisiones ni impuestos.

## 11. Histórico y versiones

- **"Cerrar cálculo"** es una acción manual que crea una **foto completa** del estado del negocio: insumos, recetas, rendimientos, capacidades, gastos del período, recargos y los datos de entrada de cada resultado. Cada versión lleva un número correlativo.
- La foto **congela los datos**: cambiar después un precio de insumo o un gasto no altera lo guardado.
- Las fotos se pueden **corregir**, pero **cada corrección queda auditada**: qué campo, valor anterior, valor nuevo y cuándo.
- **Los resultados de una versión no se guardan**: se recalculan con la lógica vigente al momento de consultarla, a partir de los datos congelados. Una mejora de fórmula mejora también la lectura de fotos viejas. (Decisión consciente: los insumos congelados no cambian, la interpretación sí.)
- El catálogo en vivo **sigue editable** después de cerrar: la foto no bloquea ni habilita nada.
- Las versiones se consultan en un destino de solo lectura ("Datos históricos").

## 12. Reglas transversales

- **Dinero y cantidades viajan como decimales exactos**, nunca como números de punto flotante. Los importes tienen hasta 2 decimales; las cantidades hasta 4.
- **Todo se recalcula en vivo.** Salvo las fotos de versión, ningún resultado de costo/precio/equilibrio se persiste: cada lectura deriva del estado actual del catálogo.
- **Multiusuario con aislamiento total:** cada usuario ve y modifica únicamente los datos de su propio negocio.
- **Borrado:** los insumos y packaging referenciados no se pueden borrar (hay que quitar la referencia primero). Los productos sí se pueden borrar siempre; el borrado es definitivo para el usuario (el registro queda inactivo por dentro para no romper las fotos). No existe "desactivar sin borrar" en esta versión.
- **Estados vacíos honestos:** cuando falta un dato para calcular (sin insumos, sin productos, sin gastos, sin capacidades, sin recargo), el sistema informa **qué falta y dónde cargarlo**, en lugar de mostrar ceros o números engañosos.
- El sistema es una **herramienta de apoyo a la decisión**, no un sistema de gestión: no lleva inventario, facturación, cuentas corrientes ni impuestos.

## 13. Fuera de alcance (no decidido o descartado)

- Gastos **directos por producto** (haría falta medir uso/tiempo por producto).
- Comisiones por venta e impuestos en el precio sugerido.
- Producción real (solo existe la capacidad planeada).
- Mermas, pérdidas y reutilización de sobrantes entre lotes: documentado como propuesta, **diferido a largo plazo**, requiere acuerdo previo.
- Reparto de indirectos por criterios distintos a capacidad (horas, ventas, porcentajes manuales): son alternativas registradas, no regla vigente.
- Vista anual del gasto: requiere decisión propia (los gastos no son uniformes entre meses).
- Desactivar un producto sin borrarlo.
- Servicios: la calculadora es solo para productos físicos.

---

## 14. Paleta de colores

Paleta oficial del producto (valores hex). Los nombres son semánticos: cada color tiene un rol, no solo un valor.

### Superficies y fondo

| Token | Hex | Uso |
| --- | --- | --- |
| `surface-canvas` | `#D8F5E3` | Fondo general de la aplicación (verde muy claro). |
| `surface-raised` | `#FFFFFF` | Superficies elevadas: tarjetas, paneles, contenido sobre el canvas. |
| `surface-tint` | `#F1FFF5` | Fondo tintado sutil, casi blanco verdoso. |
| `surface-disabled` | `#E6EDE7` | Estado deshabilitado de controles y fondos. |
| `background` (legado) | `#EAFCF1` | Fondo global vigente de compatibilidad. |

### Marca

| Token | Hex | Uso |
| --- | --- | --- |
| `brand-tile` | `#0A3D22` | Verde muy oscuro de marca: logo, tiles, superficies oscuras de marca. |
| `brand-glyph` | `#39E05A` | Verde brillante del glifo/marca sobre superficies oscuras. |
| `brand-surface` | `#1A5C3A` | Verde oscuro intermedio de marca. |
| `accent-glow` | `#3AD85C` | Acento decorativo brillante. Nunca es el único indicador de foco o estado (contraste insuficiente sobre blanco). |
| `page-glow` | `#39FF14` | Glow de página, decorativo. |
| `page-gradient-via` / `page-gradient-to` | `#D3F5E1` / `#BDEBCF` | Degradado de fondo de página. |

### Texto

| Token | Hex | Uso |
| --- | --- | --- |
| `text-primary` | `#0B1F10` | Texto principal (casi negro verdoso). |
| `text-muted` | `#4D6354` | Texto secundario/apagado. |
| `text-disabled` | `#5A6D5E` | Texto deshabilitado. |
| `text-placeholder` | = `text-muted` | Placeholder de campos. |
| `text-link` | `#127A35` | Enlaces (verde que cumple contraste sobre blanco y canvas). |
| `text-link-hover` | = `action-primary-hover` | Estado hover de enlaces. |
| `text-on-action-tonal` | `#06130A` | Texto sobre fondos de acción tonales. |
| `text-on-brand` | `#C9E6D8` | Texto sobre superficies oscuras de marca. |
| `text-on-brand-muted` | `#A9C9BA` | Texto secundario sobre marca oscura. |
| `text-on-brand-accent` | `#A7F3D0` | Acento de texto sobre marca oscura. |

### Acciones (botones y controles)

| Token | Hex | Uso |
| --- | --- | --- |
| `action-primary` | `#15803D` | Acción principal (verde). |
| `action-primary-hover` | `#166534` | Hover de la acción primaria. |
| `action-primary-pressed` | `#14532D` | Estado presionado. |
| `action-tonal` | `#E1F5E7` | Acción tonada / fondo suave de acción. |
| `focus-ring` | `#168A46` | Anillo de foco accesible. |

### Bordes

| Token | Hex | Uso |
| --- | --- | --- |
| `border-default` | `#BFE3CB` | Borde estándar. |
| `border-control` | `#5A7A60` | Borde de controles (inputs, botones). |

### Estados

| Token | Hex | Uso |
| --- | --- | --- |
| `status-success` | `#0B7A43` | Estado/feedback de éxito. |
| `surface-success` | `#E1F5E7` | Fondo de éxito (= `action-tonal`). |
| `status-warning` | `#A45C12` | Estado/feedback de advertencia. |
| `surface-warning` | `#FFF2DA` | Fondo de advertencia (ámbar suave). |
| `status-danger` | `#B3202F` | Estado/feedback de error/peligro. |
| `surface-danger` | `#FCE8EB` | Fondo de error (rosa suave). |

### Asistente de ayuda ("Mora")

| Token | Hex | Uso |
| --- | --- | --- |
| `mora-border` | `#C9A9DF` | Acento lila del asistente de ayuda. |

### Notas para el diseño

- La identidad es **verde** en toda la escala: canvas y tintes claros para fondos, verdes medios para acciones y estados, verdes oscuros para marca y texto.
- Los colores de estado (warning ámbar, danger rojo, success verde) son la única variación cromática fuera de la familia verde.
- Los acentos brillantes (`accent-glow`, `page-glow`, `brand-glyph`) son **decorativos**: el foco y los estados siempre usan los tokens semánticos (`focus-ring`, `status-*`).
- Todos los pares texto/fondo fueron elegidos por contraste accesible; al diseñar vistas nuevas conviene reutilizar los tokens semánticos en lugar de inventar combinaciones.
