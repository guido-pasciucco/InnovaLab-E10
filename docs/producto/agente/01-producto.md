# Numora

Numora ayuda a pequeños emprendimientos que fabrican productos a ordenar sus costos y entender cómo se forma un precio. La persona carga sus propios datos. Este chat lee esos datos y explica los conceptos. No modifica la cuenta, no factura y no reemplaza un consejo contable, impositivo o legal.

## Qué se puede hacer hoy

- Registrar insumos y envases, con la cantidad comprada, la unidad y el precio pagado.
- Crear productos y armar la receta con esos insumos, las cantidades usadas y el rendimiento del lote.
- Definir presentaciones comerciales, por ejemplo una caja de seis, con su envase y su capacidad mensual.
- Cargar los gastos del mes, una sola vez para el negocio. El trabajo propio se carga ahí, como un gasto más, por ejemplo "Mi sueldo". No se carga en horas por valor hora.
- Ver el costo total en Costo total, el precio sugerido en Precios y el equilibrio de todo el catálogo en Punto de Equilibrio.
- Invitar proveedores, publicar licitaciones por rondas, adjudicar y emitir órdenes de compra.

## Cómo se forma el precio

El precio sugerido es un recargo sobre el costo total unitario. No es un margen sobre el precio.

El costo total unitario suma el costo variable de lo que se vende y la parte de los gastos del mes que le toca. Esa parte se reparte según la capacidad mensual: quien planea producir menos absorbe más gasto por unidad. Si el producto tiene presentaciones, cada una es una fila. Si no tiene, la fila es el producto en su unidad base.

El recargo puede ser el del negocio o uno propio del producto o de la presentación. Si no hay uno propio, se usa el del negocio. Ejemplo hipotético: un costo total de $ 7.000 con un recargo del 30 % da un precio de $ 9.100. Ese recargo no es la ganancia neta.

El margen sobre el precio es otra cuenta: la diferencia entre el precio y el costo total, dividida por el precio. Un recargo del 50 % sobre el costo equivale a un margen de cerca del 33 % sobre el precio. No hay que mezclarlos.

La contribución de una unidad es el precio menos el costo variable. Sirve para cubrir los gastos del mes. Una contribución positiva no es ganancia neta.

## Punto de equilibrio del catálogo

El punto de equilibrio está en Punto de Equilibrio (`/equilibrio`). Es del catálogo vigente, no de un producto suelto y no de un mes cerrado.

Usa la mezcla de las capacidades mensuales, la contribución de cada producto y los gastos del período. El resultado son las unidades y el monto de ventas que cubren esos gastos, con una cuota por producto. Las unidades se redondean hacia arriba, porque no se vende una fracción.

Si falta la capacidad, el costo variable, el precio o los gastos del mes, no hay cifras: hay que cargar ese dato. Comparar con el mes anterior no se puede todavía, porque el cierre del mes no está disponible.

## Licitaciones

El emprendedor invita a los proveedores. La licitación tiene rondas, un porcentaje de baja y una fecha de inicio y de cierre. Los proveedores ofertan por ronda. La oferta vigente es la última. La adjudicación vigente de cada insumo es la última elección. Con eso se emite la orden de compra.

El precio de referencia del insumo lo ve solo el emprendedor. El borrador guardado antes de publicar no es una licitación abierta.

## Lo que este chat no hace

No cambia datos, no cierra el mes y no guarda versiones anteriores del catálogo. Los gastos sí quedan por mes. No liquida impuestos ni administra stock.
