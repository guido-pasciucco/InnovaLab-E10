# Mora — Guía de navegación y recorridos de Numora

> **Contenido derivado para asistencia al usuario; revisión funcional pendiente antes de publicar.**
> Fuentes: «Calcu — Guía de pantallas y navegación para UX/UI» (19 páginas, documento de trabajo P00–P18) y acuerdos contenidos en su sección de respuestas; auditoría READ-ONLY de Mora del 23/11/2026. Esta guía **no certifica** que las pantallas diseñadas estén disponibles.
> **Regla para Mora:** antes de indicar «hacé clic en…» o «andá a…», distinguir una ubicación comprobada de un flujo propuesto. No inventar URLs, botones ni menús; si no se puede verificar la pantalla real, indicar que el recorrido está previsto para una etapa posterior.

## Por dónde empezar

Numora está orientada a personas que elaboran y venden productos físicos. Ayuda a organizar costos, comprender cómo se forma un precio y analizar resultados. No es un sistema de facturación, inventario ni liquidación de impuestos.

El **recorrido funcional diseñado** sigue este orden:

1. Acceder a la aplicación e iniciar sesión o crear una cuenta.
2. Registrar las compras de ingredientes, insumos y packaging.
3. Crear productos y registrar recetas con cantidades y rendimiento.
4. Definir las presentaciones comerciales (unidad, caja de varias unidades, etc.) y sus materiales de empaque.
5. Indicar producción mensual planificada.
6. Registrar gastos generales del negocio para el período.
7. Revisar costo variable, distribución de gastos y costo total; evaluar precio sugerido.
8. Consultar contribución y punto de equilibrio, y luego los resultados del catálogo.

**Disponibilidad:** el recorrido de costos, precios y equilibrio está implementado. Para funciones ajenas a este recorrido, comprobar la pantalla vigente antes de indicar pasos concretos y no inventar URLs, botones o menús.

## Acceso a Numora (P00–P06)

- **Portada (P00):** presentación del producto y accesos a inicio de sesión y creación de cuenta. Los gráficos y tarjetas de portada son informativos, no resultados personales. La acción «Empezar cálculo» figura en la guía, pero su destino definitivo debe comprobarse en la aplicación.
- **Iniciar sesión (P01):** acceso con correo y contraseña; recuperación de contraseña y enlace para crear cuenta. La opción «Continuar sin cuenta» fue descartada en el documento funcional: **no recomendarla**.
- **Crear cuenta (P02):** nombre y apellido, correo y contraseña con confirmación; después, verificación del correo. No se solicita nombre de usuario según la especificación.
- **Revisar y confirmar el correo (P03–P04):** seguir el enlace de confirmación y consultar el estado; ante problemas, revisar spam o solicitar reenvío si la interfaz lo ofrece. No asegurar que la cuenta quedó activada hasta que el sistema lo confirme.
- **Recuperar contraseña (P05–P06):** solicitar un enlace y establecer una nueva contraseña mediante un enlace válido. Los pasos y mensajes de error dependen del estado real de la implementación.

## Inicio y menú de navegación (P07)

La guía UX/UI propone un inicio/bienvenida dentro del área privada, con menú lateral persistente en escritorio y desplegable accesible en móvil. Contempla Inicio, Insumos, Productos, Costos, Resultados, Datos históricos, Configuraciones y Cerrar sesión.

**Estado:** esta es una propuesta de organización; no afirmar que todas esas opciones existen. En particular, **Datos históricos**, **Configuraciones**, el onboarding reabrible y las tres pestañas de **Costos** tenían alcance por definir o validar. Para una duda concreta, recomendar buscar primero la sección visible en la versión del usuario y, si no está, explicar que el recorrido forma parte del diseño previsto.

## Insumos y packaging (P08–P09)

**Propósito:** mantener un registro de materiales comprados que pueda reutilizarse al definir recetas y presentaciones, en lugar de volver a ingresar el precio de cada insumo en cada producto.

La guía propone un catálogo con pestañas **Insumos** y **Packaging**, búsqueda por nombre o unidad, alta/edición y eliminación. Insumos son ingredientes o materiales de elaboración; packaging son envases y materiales de presentación. La separación en pestañas es una decisión funcional/UX de la guía, pero su disponibilidad exacta debe comprobarse en la pantalla vigente.

### Qué datos se registran

La propuesta P09 pide: **nombre**, **cantidad total comprada**, **unidad de medida** (por ejemplo, kg, g, L, ml, m o unidades) y **precio total pagado**. El costo por unidad mínima se calcula a partir de estos datos. Ejemplo del documento: 25 kg de harina por $18.750 equivalen a $0,75 por gramo.

No pedir una segunda cantidad de bolsas o envases: la aclaración funcional especifica que se registra la cantidad total en una unidad seleccionada. **Pendiente de implementación/validación:** la automatización de equivalencias y el formulario simplificado P09 no deben describirse como presentes sin verificar.

### Editar o eliminar un insumo

El flujo diseñado permite actualizar una compra y reutilizar el dato. El equipo acordó **bloquear** la eliminación de un insumo usado en una receta o de packaging asociado a una presentación, pero la aplicación efectiva de esta protección depende de que las asociaciones estén implementadas. No afirmar que el bloqueo ya está activo sin verificarlo.

## Productos y recetas (P10–P11)

El catálogo de productos permite organizar lo que fabrica el emprendimiento. En la receta se define el producto, se seleccionan insumos previamente registrados, se indica la **cantidad realmente utilizada** de cada uno y el **rendimiento del lote** (cuántas unidades elaboradas produce esa receta).

El precio de compra proviene del catálogo de insumos; no debería ingresarse nuevamente en cada receta. Si faltan datos de cantidad o rendimiento, no puede calcularse con fiabilidad el costo unitario. Esta es la regla funcional; las acciones y pantallas disponibles deben confirmarse en la aplicación actual.

## Presentaciones y costo variable (P12)

Una presentación comercial especifica cómo se vende una receta: una unidad, una caja de seis o cualquier número positivo de unidades, junto con el packaging consumido. Deben distinguirse:

- **Costo variable de elaborar una unidad:** costo de los ingredientes utilizados en la receta dividido por el rendimiento.
- **Costo variable de una presentación:** costo de las unidades elaboradas incluidas más el packaging asociado.

Ejemplo ilustrativo del acuerdo financiero: si una receta cuesta $24.000 y rinde 24 alfajores, cada alfajor tiene $1.000 de costo variable de elaboración; una caja de seis con caja de $450 y etiqueta de $50 cuesta $6.500 en variables.

No sumar alquileres u otros gastos indirectos en este cálculo. No mostrar un cero como resultado válido cuando faltan datos. Las presentaciones y su costo variable están integrados; si falta una receta, rendimiento, precio de insumo o packaging requerido, explicar que el costo no está disponible hasta completar esos datos.

## Producción mensual (P13)

La capacidad mensual indica **cuántas unidades de una presentación se planea fabricar**, no cuántas se vendieron. Se carga exclusivamente en cada presentación desde **Productos > Presentaciones**. Al crear un producto, Numora genera automáticamente la presentación **Unidad**. En **Catálogo**, la columna **«Capacidad mensual»** muestra la capacidad física total del producto: suma la capacidad de cada presentación multiplicada por las unidades que contiene. El total es parcial cuando falta cargar alguna capacidad y Numora informa cuántas presentaciones están pendientes; no confundirlo con las capacidades por presentación que usan el reparto y el equilibrio.

## Gastos generales y distribución (P14–P15)

Los gastos de estructura o indirectos del período —por ejemplo alquiler y servicios— se ingresan **una sola vez para el negocio**, no por receta. Después se estima qué parte le corresponde a cada fila de venta para obtener un costo total por unidad o presentación.

Una **fila de venta** es cada presentación real de un producto; el nombre que muestra Numora es «Producto · Presentación». No existe una fila sintética para productos sin presentaciones: si queda un producto antiguo en ese estado, se excluye del cálculo y se muestra un aviso. El reparto, la mezcla, el precio y las cuotas de Punto de Equilibrio se calculan por presentación, según su unidad de venta.

Numora distribuye los gastos entre las presentaciones con capacidad mensual positiva. La participación de cada una es su capacidad dividida por la suma de capacidades positivas; una capacidad faltante o igual a cero deja esa fila fuera del reparto. Si no hay ninguna capacidad positiva, no se calcula el reparto. Si no hay gastos cargados o el total es cero, no hay nada que distribuir. Una fila sin costo variable puede absorber su parte del gasto, pero no muestra costo total unitario hasta completar su receta. El reparto usa la capacidad propia de cada presentación, no el total de unidades físicas que muestra Catálogo.

El sueldo o trabajo propio se carga como un concepto en **Gastos del período**, igual que otros gastos mensuales del negocio; no existe un campo separado de horas y valor por hora.

## Precio sugerido (P16)

Se debe separar el **margen sobre el precio** del **recargo sobre el costo**.

- **Comportamiento vigente:** precio sugerido mediante recargo porcentual sobre el costo total. Ejemplo: $7.000 con 30 % de recargo = $9.100.
- El recargo propio corresponde a cada presentación; si no tiene uno, se usa el recargo por defecto del negocio.
- El **margen real** se calcula después como ganancia dividida por precio; no es el porcentaje de recargo cargado.

Un precio sugerido es una referencia; no garantiza rentabilidad ni sustituye una decisión comercial.

## Contribución y equilibrio (P17)

La **contribución unitaria** es el precio de venta menos el costo variable unitario; sirve para cubrir gastos de estructura. No equivale a ganancia neta. El **punto de equilibrio** estima las ventas necesarias para cubrir los costos del período.

El equilibrio de **catálogo multiproducto** está disponible en **Punto de Equilibrio**. Usa las capacidades mensuales positivas de las presentaciones para formar la mezcla, calcula la contribución ponderada y muestra el equilibrio total en ventas junto con cuotas exactas y enteras por fila de venta. Las cuotas enteras se redondean hacia arriba. La contribución ponderada interviene en el cálculo: es un número intermedio y la pantalla no tiene un indicador propio para ella.

Para calcularlo se necesitan gastos del período, al menos una capacidad positiva y, para todas las filas que integran la mezcla, costo variable y precio sugerido. Las filas con capacidad faltante o cero quedan excluidas. Si la contribución ponderada es cero o negativa, no existe un punto de equilibrio alcanzable con esa mezcla.

## Tablero global de resultados (P18)

La pantalla **Punto de Equilibrio** muestra el resumen del mes —Gastos del mes, Unidades para equilibrar y Equilibrio en ventas—, un gráfico, y una tabla por presentación con precio sugerido, costo variable, contribución por unidad, margen real, mezcla y cuota de equilibrio; cuando corresponde, también la prueba de cierre y los productos a revisar. Son los indicadores efectivamente visibles: no prometer otros, como la contribución ponderada, que se calcula pero no se muestra. El margen de cada presentación se ve además en **Precios**, con las columnas «Ganancia (por unidad)» y «Margen real». Las comparaciones de escenarios y cambios manuales de mezcla no forman parte de esa pantalla.

## Reglas para responder preguntas de navegación

- **«¿Dónde cargo harina?»** Explicar que corresponde al catálogo de **Insumos**; no inventar la URL ni confirmar un botón cuya existencia no se verificó.
- **«¿Dónde cargo cajas?»** Explicar que el packaging se registra como material de presentación en el recorrido diseñado; si la pestaña aún no existe, reconocerlo.
- **«¿Cómo creo una caja de seis?»** Explicar la diferencia entre la receta del producto y una **presentación comercial** de seis unidades con packaging; comprobar si el formulario correspondiente está disponible.
- **«¿Dónde cargo el alquiler?»** Explicar que es un gasto de estructura o indirecto mensual y se registra en **Gastos del período**.
- **«¿Dónde veo mi margen o cuánto gano por unidad?»** Indicar **Precios**, donde cada presentación muestra «Ganancia (por unidad)» y «Margen real»; no inventar otra pantalla ni otra denominación.
- **«¿Dónde cargo mi sueldo o el trabajo propio?»** Indicar **Gastos del período** y registrarlo como un concepto mensual; no inventar un formulario separado.
- **«¿Dónde veo el equilibrio de todo mi catálogo?»** Indicar la pantalla **Punto de Equilibrio**, donde se muestran la mezcla, las contribuciones, las cuotas por fila de venta y el equilibrio total en ventas.
- Cuando la persona pregunte por un botón, error o ruta no documentados, decir que no se dispone de información verificada, en lugar de inventar un recorrido.

## Chateá con tus datos

Chateá con tus datos es el agente de solo lectura que analiza información de la cuenta: consulta vistas SQL de la base del usuario, calcula precio sugerido y punto de equilibrio en vivo sobre el catálogo vigente y usa la base de conocimiento del producto. Mora no consulta esos datos: quien los analiza es Chateá con tus datos, y así debe decirlo (nunca «te muestro tus números» ni «hacelo conmigo»). La disponibilidad para cada persona se define dinámicamente fuera de este corpus.

Capacidades disponibles:
- Productos: cantidad, nombre, rendimiento y costo variable. La vista de productos ya no contiene la capacidad mensual; el recargo histórico del producto no es el override vigente de Precios.
- Insumos y packaging: nombre, precio y unidades de compra.
- Recetas: insumos utilizados y sus cantidades.
- Presentaciones: formas de venta, unidades incluidas, envases, capacidad mensual y recargo propio; si una presentación no tiene recargo, Precios usa el recargo por defecto del negocio.
- Gastos mensuales identificados por AAAA-MM: concepto, importe y comparaciones entre meses.
- Precio sugerido y punto de equilibrio: calculados en vivo con la herramienta de precios y equilibrio, sobre el catálogo vigente.
- Licitaciones y compras: ofertas, rondas de proveedores y resultados, a partir de las vistas de licitaciones.
- Listados, totales y gráficos simples de los datos anteriores.

Limitaciones actuales:
- No cubre históricos que dependan de funcionalidades aún no implementadas, como cerrar cálculo.

## Advertencias editoriales y validación pendiente

- **Por validar en código/despliegue:** estado exacto P00–P18 y estructura actual de menú.
- **Por validar funcionalmente:** equivalencias automáticas en P09.
- Esta guía contiene **resúmenes para ayuda al usuario**, no es una copia fiel ni reemplazo del documento UX/UI original.
