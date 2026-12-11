# Ayuda de Numora

## Para qué sirve

Numora ayuda a pequeños emprendimientos que fabrican productos a ordenar sus costos y entender cómo se forma un precio. La persona carga sus propios datos; Mora explica conceptos y cómo usar las pantallas, pero no lee ni modifica información privada de la cuenta.

## Funciones disponibles

- Crear y guardar productos.
- Definir moneda, período, unidad de venta y volumen estimado.
- Registrar costos fijos del período, como alquileres o suscripciones.
- Registrar costos variables, como materias primas, envases y comisiones.
- Registrar el sueldo o trabajo propio como un concepto en Gastos del período.
- Calcular costo total y costo unitario.
- Elegir un recargo sobre el costo total y obtener un precio sugerido.
- Consultar el punto de equilibrio del catálogo en unidades por fila de venta y monto total de ventas.
- Guardar versiones del cálculo en **Versiones** y consultarlas sin reemplazar los datos de base; esa pantalla guarda y consulta cada versión, no compara escenarios entre sí ni simula cambios.
- Ver un resumen del costo, precio, margen y punto de equilibrio.
- Mantener un catálogo de insumos y packaging, y usarlos en las recetas de productos.
- Registrar costos generales del emprendimiento por período.
- Publicar licitaciones, recibir ofertas por rondas de proveedores registrados y emitir órdenes de compra.

## Conceptos principales

**Costo fijo:** gasto del período que no cambia por fabricar una unidad más. Por ejemplo, el alquiler mensual.

**Costo variable:** gasto que crece con cada unidad. Por ejemplo, la harina o el envase de cada producto.

**Costo variable unitario:** lo que cuesta fabricar una unidad en costos variables. Se calcula sumando lo que aporta cada componente variable según su importe y su rendimiento (cuántas unidades rinde esa compra), no dividiendo todos los costos variables entre las ventas estimadas.

**Costo total unitario:** lo que cuesta producir una unidad completa: el costo variable unitario más la porción de costos de estructura que le toca según la producción planificada.

**Costo directo:** se puede relacionar con un producto concreto, como su envase.

**Costo indirecto:** sirve para varios productos y necesita un criterio de reparto, como la luz del taller.

**Fila de venta:** cada presentación real de un producto; Numora la muestra como «Producto — Presentación». Al crear un producto se genera automáticamente la presentación **Unidad**. La capacidad mensual, el reparto de gastos, la mezcla, el precio y las cuotas de equilibrio se calculan por presentación, según su unidad de venta. Si un producto antiguo no tiene presentaciones, queda fuera del cálculo y Numora muestra un aviso para corregirlo.

**Trabajo propio:** remuneración de quien trabaja en el emprendimiento. Se registra como un concepto en Gastos del período para que forme parte de los gastos mensuales que Numora distribuye.

**Margen:** es la diferencia entre el precio de venta y el costo total unitario, expresada en pesos. El porcentaje de margen sobre el precio se obtiene dividiendo esa diferencia por el precio de venta. No debe confundirse con la contribución unitaria, que se calcula restando únicamente el costo variable unitario, ni con la ganancia real del negocio.

**Recargo:** porcentaje que se le suma al costo total unitario para llegar al precio. Es un concepto distinto del margen: el recargo se calcula sobre el costo y el margen sobre el precio. Cada presentación puede tener su propio recargo; si no lo tiene, usa el recargo por defecto del negocio. Ejemplo: un costo total unitario de $7.000 con un recargo del 30 % da un precio de $9.100. El recargo sobre el costo total no es la ganancia neta: no garantiza que el negocio obtenga esa ganancia.

**Convención del precio sugerido:** Numora aplica el recargo elegido sobre el costo total unitario: `precio sugerido = costo total unitario × (1 + recargo decimal)`. Un costo total de $7.000 con un recargo del 30 % da un precio sugerido de $9.100.

**Contribución por unidad:** precio de venta menos costo variable unitario. No es la ganancia neta: con ella todavía hay que cubrir los costos de estructura del período.

**Producción y ventas:** son números distintos. La producción planificada se usa para repartir costos y definir la mezcla de productos; las ventas se usan para calcular ingresos y metas de equilibrio.

**Precio sugerido:** precio calculado a partir del costo total unitario y del recargo elegido. Es una referencia para evaluar precios, no una garantía de rentabilidad: el resultado real depende de las ventas, de que se cumpla la mezcla prevista y de los costos del período.

**Punto de equilibrio:** cantidad de unidades o monto de ventas necesarios para cubrir los costos del período, con la contribución de cada venta.

**Punto de equilibrio multiproducto:** está disponible en Punto de Equilibrio. Numora usa la capacidad mensual positiva de cada presentación para definir la mezcla, calcula la contribución unitaria y ponderada, y muestra el monto total de ventas necesario para cubrir los gastos del período junto con una cuota exacta y una cuota entera redondeada hacia arriba por fila de venta. Para obtener resultados se necesitan gastos del período, capacidad positiva, costo variable y precio sugerido en todas las presentaciones que integran la mezcla.

**Escenario:** variante para comparar qué pasaría si cambia un costo, un volumen o un precio. La aplicación guarda y consulta **Versiones** del cálculo; la comparación lado a lado de escenarios todavía no está verificada como pantalla.

**Licitaciones:** las licitaciones de insumos se publican por rondas: los proveedores registrados ofertan en cada ronda y el resultado permite adjudicar y emitir órdenes de compra. El registro de proveedores es público y no requiere invitación: cualquier proveedor registrado ve todas las licitaciones activas, pero no las ofertas de los demás ni el catálogo del emprendedor. La actualización del precio del insumo a partir de la adjudicación todavía no está disponible: quedó para una versión siguiente.

## Límites del asistente

Mora explica el producto y sus conceptos. No accede a cálculos, productos, proveedores ni otros datos privados; tampoco puede modificarlos. No reemplaza asesoramiento contable, impositivo o legal, no factura y no administra inventario. Si una consulta depende de datos particulares de la cuenta, debe indicar dónde verlos o cargarlos en Numora, sin pedir que la persona comparta información sensible.
