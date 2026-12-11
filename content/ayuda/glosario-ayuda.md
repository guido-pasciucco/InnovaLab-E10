# Mora — Glosario de costos, precios y resultados

> **Contenido derivado para asistencia al usuario; revisión funcional pendiente antes de publicar.**
> Fuente: «Glosario v 1.4s - numora» (5 páginas). Las definiciones se adaptaron a un lenguaje de ayuda y se contrastaron con las funciones vigentes de costos, precios y Punto de Equilibrio.
> **Regla para Mora:** explicar el concepto sin prometer que existe una pantalla o fórmula concreta en la versión actual. Distinguir siempre entre valor unitario, por presentación y por mes.

## Antes de interpretar el tablero

- **Datos cargados:** los costos se basan en precios y cantidades informados por el usuario, no en una actualización automática por inflación.
- **Impuestos:** el glosario describe un cálculo de costos sin liquidar impuestos, percepciones o retenciones. No ofrecer asesoramiento impositivo.
- **Cantidades y merma:** la receta debe reflejar lo que realmente se utiliza, incluida la merma cuando corresponde.
- **Trabajo propio:** la remuneración de quien trabaja en el emprendimiento se registra como un concepto en Gastos del período para no subestimar los costos mensuales.
- **Gastos de estructura:** Numora los distribuye entre las filas con capacidad mensual positiva, en proporción a esa capacidad.

## Costo variable

**Qué es.** Costo de insumos y materiales que varía con las unidades elaboradas, como ingredientes o envases.

**Para qué sirve.** Permite conocer lo que cuesta producir antes de distribuir gastos generales y detectar insumos costosos. Que el costo sea variable no significa que sea igual al precio de compra de un paquete completo: importa la cantidad utilizada.

## Costo variable unitario (CVU)

**Qué es.** Costo variable correspondiente a una unidad elaborada.

**Cómo se obtiene.** Se suman los costos de insumos realmente utilizados en la receta y se divide por el rendimiento declarado. Para una presentación comercial, se agrega el costo de packaging correspondiente y de todas las unidades que contiene.

**Para qué sirve.** Comparar productos, revisar consumo de materiales y calcular la contribución por venta. **No confundir** con el costo total unitario ni con el costo variable de una caja con empaque.

## Gastos fijos, indirectos y de estructura

**Qué son.** Gastos generales del período que no se identifican directamente con cada unidad elaborada, como alquiler, servicios, seguros o ciertos sueldos.

**Matiz importante.** El PDF original usa «fijos», «indirectos» y «de estructura» como equivalentes pedagógicos. **No son sinónimos universales en contabilidad.** En la aplicación se debe seguir la clasificación funcional aprobada; no inventar un criterio automático de distribución.

## Costo total unitario

**Qué es.** Costo variable unitario más la porción de gastos de estructura asignada a la unidad según las reglas del período.

**Para qué sirve.** Evaluar si el precio cubre los costos estimados en el escenario de producción. El valor puede variar si cambian insumos, gastos o producción planificada.

Numora muestra este costo cuando hay gastos del período, capacidad positiva y costo variable disponible. Sin gastos no hay nada que repartir; una capacidad faltante o cero deja la fila fuera del reparto.

## Precio sugerido

**Qué es.** Precio de referencia calculado usando el costo y el porcentaje establecido en el mecanismo de precio. Es orientativo; además importan la competencia, el mercado y el comportamiento real de las ventas.

**Fórmula vigente:** **recargo sobre el costo total**; `precio sugerido = costo total unitario × (1 + recargo decimal)`. Por ejemplo, un costo total de $7.000 con 30 % de recargo da $9.100. Es una referencia y no garantiza rentabilidad.

## Margen en pesos

**Qué es.** Diferencia entre precio de venta y costo total unitario: `precio de venta − costo total unitario`.

**En Numora.** En la pantalla **Precios** aparece como **«Ganancia (por unidad)»**, por presentación.

**Para qué sirve.** Comparar cuánto queda por unidad una vez considerados los costos asignados. Es una estimación bajo los supuestos cargados, **no necesariamente ganancia neta realizada**.

## Margen sobre el precio

**Qué es.** Parte del precio de venta que representa el margen en pesos.

**Cómo se calcula.** `(precio de venta − costo total unitario) / precio de venta × 100`, cuando el precio es válido y distinto de cero.

**En Numora.** En la pantalla **Precios** aparece como **«Margen real»** (ganancia ÷ precio sugerido), por presentación; ahí conviene mirarlo cuando la persona pregunta por su margen.

**Ejemplo del documento.** Un producto cuesta $200 y se vende a $300: el margen es $100 y equivale al 33,3 % del precio.

## Recargo sobre el costo (markup)

**Qué es.** Porcentaje añadido al costo total para obtener un precio. No es el mismo porcentaje que el margen sobre el precio.

**Cómo se calcula.** `(precio de venta − costo total unitario) / costo total unitario × 100`, cuando el costo es válido y mayor que cero.

**Ejemplo del documento.** Costo $200, precio $300: recargo 50 %, mientras el margen sobre el precio es 33,3 %. Otras equivalencias del PDF: recargo 20 % → margen ≈16,7 %; recargo 100 % → margen 50 %.

**Precaución:** el título original «Margen sobre el costo total — % Recargo» mezcla nombres. Para evitar ambigüedad, Mora debe llamarlo **recargo**, diferenciándolo del margen sobre precio.

## Contribución de una unidad

**Qué es.** Dinero aportado por cada venta después de cubrir únicamente el costo variable de esa unidad o presentación.

**Cómo se calcula.** `precio de venta − costo variable unitario`.

**Para qué sirve.** Saber cuánto aporta la venta para cubrir gastos de estructura y, una vez cubiertos, contribuir al resultado. **Contribución positiva no significa ganancia neta.**

## Capacidad del mes / objetivo de producción

**Qué es.** Cantidad que se **planea fabricar** durante el mes. No es venta real, pedidos actuales ni necesariamente el máximo físico posible.

**Para qué sirve.** Planificar producción, distribuir los gastos del período y definir la mezcla usada por Punto de Equilibrio. Se carga exclusivamente en cada presentación. Sólo las capacidades positivas participan; cero y capacidad faltante quedan fuera.

**Capacidad y unidades físicas.** La capacidad usada para el reparto y el equilibrio se cuenta en la unidad de venta de cada presentación (por ejemplo, cajas). Las unidades físicas elaboradas de un mes son las presentaciones planificadas por las unidades que contiene cada una (500 cajas × 6 = 3.000 alfajores). En **Catálogo**, la columna **«Capacidad mensual»** muestra la capacidad física total del producto sumando esos resultados de todas sus presentaciones. El total es parcial cuando falta cargar alguna capacidad y Numora informa cuántas presentaciones están pendientes; no reemplaza las capacidades por presentación usadas en los cálculos.

## Mezcla de productos

**Qué es.** Participación de cada fila de venta —siempre una presentación real— en el volumen de producción planificado. Al crear un producto, Numora genera automáticamente la presentación **Unidad**; un producto antiguo sin presentaciones se excluye del cálculo y se informa mediante un aviso.

**Cálculo conceptual del glosario.** `producción planificada de la fila / producción planificada total` cuando las unidades son comparables y el criterio está validado.

**Para qué sirve.** Comprender cuánto depende el negocio de cada producto y estudiar escenarios de equilibrio.

Numora calcula y presenta esta mezcla en **Punto de Equilibrio** usando las capacidades mensuales positivas.

## Contribución ponderada

**Qué es.** Promedio de contribuciones unitarias considerando la participación de cada fila de venta en la mezcla.

**Para qué sirve.** Analizar el punto de equilibrio cuando se venden varios productos con contribuciones diferentes.

Numora la calcula para obtener el equilibrio del catálogo. Si la contribución ponderada es cero o negativa, no hay un equilibrio alcanzable con esa mezcla.

## Punto de equilibrio

**Qué es.** Nivel de ventas en que la contribución de las ventas alcanza a cubrir los gastos de estructura del período: bajo los supuestos del cálculo, ingresos y costos se equilibran.

**Para qué sirve.** Definir metas mínimas de ventas y evaluar cambios de precios, costos o volumen.

El equilibrio multiproducto está disponible en **Punto de Equilibrio** cuando existen gastos del período, capacidad positiva, costos variables y precios sugeridos para todas las filas de la mezcla.

## Unidades de equilibrio de una mezcla

**Qué son.** Volumen combinado teórico de ventas necesario para cubrir los gastos de estructura, **respetando una mezcla de productos supuesta**.

**Para qué sirven.** Transformar un escenario de equilibrio multiproducto en una meta de unidades.

Numora calcula el volumen exacto con la contribución ponderada de la mezcla y muestra también cuotas por fila de venta.

## Cuota en unidades por presentación

**Qué es.** Parte del objetivo total de ventas en unidades asignada a cada fila de venta —siempre una presentación real— conforme a una mezcla teórica.

**Para qué sirve.** Definir metas por presentación dentro del escenario multiproducto.

Numora muestra la cuota exacta y una cuota entera redondeada hacia arriba. La cuota no es un cálculo independiente: sale del equilibrio total del catálogo y de la mezcla, y cambia si cambia cualquiera de esos insumos. Alcanzarla no garantiza el resultado si cambian precios, mezcla, cantidades o gastos del período.

## Facturación por presentación vinculada al equilibrio

**Qué es.** Ingreso de venta asociado a la cuota teórica de unidades de una fila de venta.

**Cálculo conceptual.** `cuota en unidades × precio de venta`.

**Para qué sirve.** Traducir cuotas de ventas a importes monetarios para planificar objetivos.

Esta facturación forma parte del cálculo que compone el equilibrio total en ventas del catálogo.

## Equilibrio en pesos

**Qué es.** Ingresos totales necesarios, bajo los supuestos de costos y mezcla, para alcanzar el equilibrio del período.

**Para qué sirve.** Comparar metas de facturación con la estructura de costos y medir el margen de seguridad ante cambios de ventas.

Está disponible como **Equilibrio en ventas** en la pantalla Punto de Equilibrio.

## Indicadores destacados del tablero diseñado

Punto de Equilibrio muestra gastos del mes, unidades para equilibrar, equilibrio en ventas, gráfico y una tabla por fila de venta con precio, costo variable, contribución, margen real, mezcla y cuota.

## Qué debe recordar Mora

- No confundir costo variable unitario con costo total unitario, ni con costo de presentación.
- No equiparar **margen** con **recargo**: tienen denominadores distintos.
- No confundir contribución positiva con ganancia neta.
- No usar producción planificada como si fueran ventas reales.
- Explicar las condiciones necesarias antes de interpretar un resultado multiproducto.
- Si la pregunta requiere datos concretos de la cuenta, aclarar que Mora no accede a esos datos privados.

## Validación pendiente

Revisar con el equipo la clasificación contable de cada gasto y cualquier cambio futuro en las etiquetas del tablero; Mora no reemplaza asesoramiento profesional.
