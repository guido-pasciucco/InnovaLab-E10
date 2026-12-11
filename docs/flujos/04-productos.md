# 04 — Productos

Alta y edición de productos, sus recetas y sus presentaciones. Aquí se obtiene el **costo variable unitario (CVU)** que después alimenta el reparto de indirectos, el precio y el equilibrio.

## Recorrido

1. El usuario entra a **Productos** desde el menú, desde la página inicial o desde Insumos.
2. Crea un producto con **nombre y rendimiento** (2026-11-29: la receta ya no se carga en este paso; 2026-12-08, #340: tampoco la capacidad mensual, que se carga en las presentaciones).
3. Desde el catálogo abre **Ingredientes** y arma la receta renglón por renglón, eligiendo insumos ya cargados y su cantidad y unidad. Cada renglón se guarda y se valida por separado.
4. El sistema muestra el CVU en la pantalla de ingredientes y lo recalcula en vivo ante cualquier cambio. Un producto sin ingredientes se guarda igual y no tiene costo variable mientras tanto.
5. Puede agregar cuantos productos quiera, editarlos o borrarlos. No hay cierre de lista.

## Datos del producto

| Dato | Regla |
| --- | --- |
| Nombre | Texto libre. |
| Receta | Cero o más renglones (2026-11-29: antes hacía falta al menos uno). Cada renglón = insumo del catálogo + cantidad usada + unidad de la cantidad usada, validados de a uno. Sin campo "modo de compra". |
| Rendimiento | Un solo valor para toda la receta (no por renglón). Default `1`, debe ser > 0. Todas las cantidades se cargan para ese rendimiento. |
| Capacidad mensual | **No es un dato del producto** (2026-12-08, #340): vive en cada presentación. Al crear el producto se genera la presentación `Unidad`, con una unidad por presentación y sin capacidad cargada. |

## Cálculo del CVU

```text
costo del renglón = (precio de compra del insumo ÷ cantidad de compra del insumo) × cantidad usada
costo de la receta = Σ costo de renglones        (para el rendimiento declarado)
CVU = costo de la receta ÷ rendimiento            (siempre por 1 unidad de producto)
```

La conversión de unidades ocurre dentro de la misma familia del catálogo de insumos.

## Validaciones al cargar un renglón

- El insumo existe y pertenece al catálogo del usuario.
- La unidad usada es de la **misma familia** que la unidad de medida del insumo.
- La cantidad usada es **> 0**.
- No hay otro renglón con el **mismo insumo**.

Si hay error, se marca en el formulario y el renglón no entra al cálculo hasta corregirlo. Al corregirlo, todo se recalcula en vivo.

## Capacidad y presentación de resultados

- El producto ya no tiene campo de capacidad (2026-12-08, #340): toda la capacidad que entran en Costo total, Precios y Equilibrio sale de las presentaciones. La receta no muestra ningún bloque de capacidad.
- Al crear un producto se genera en la misma operación la presentación `Unidad` con **una unidad por presentación y sin capacidad cargada**, para que se pueda vender desde el primer momento. La capacidad se completa después desde Presentaciones.
- Cada presentación tiene su propia capacidad mensual: cuántas de esa presentación se pueden hacer por mes. Se carga en el formulario de la presentación y es el **único** lugar donde se carga.
- El listado no guarda un total: lo calcula en cada lectura sumando `capacidad × unidades por presentación` de las presentaciones del producto. Si alguna no tiene capacidad, muestra el parcial y avisa `falta cargar N presentación(es)` en vez de asumir 0.
- Con capacidad `0` o vacía se guarda igual, se avisa y se excluye del prorrateo; el CVU se calcula de todas formas porque depende de la receta, no de la capacidad.
- La capacidad no es del período: para un mes nuevo se edita cada presentación.
- Un producto sin presentaciones **no rompe los cálculos**: queda fuera del reparto, se registra en el log y las pantallas de Costo total, Precios, Equilibrio e Inicio muestran el aviso. Después de la migración de #340 y con la regla de no borrar la última presentación, este caso no debería darse.

## Presentaciones

Cada producto puede tener presentaciones —por ejemplo "Unidad" o "Caja x6"— con nombre único dentro del producto, cantidad entera de unidades mayor que 0 y una lista opcional de **packaging del catálogo**, cada uno con su cantidad y una unidad de la misma familia (antes estuvo descartada de momento y hoy está vigente).

```text
costo de la presentación = costo de la receta × unidades ÷ rendimiento + Σ costo del packaging
```

El packaging no se divide por el rendimiento: se suma entero a la presentación que lo usa. El precio del packaging se carga una sola vez en la pestaña Packaging del catálogo; si cambia, cambia el costo de todas las presentaciones que lo usan.

La pantalla propia del producto (P12) muestra por separado el costo variable de elaborar una unidad y el de cada presentación, con su desglose. Si falta un dato —receta incompleta, rendimiento inválido o packaging sin precio— avisa en vez de mostrar `$0` como si fuera válido. No suma gastos indirectos.

Un packaging usado por una presentación no se puede borrar ni cambiar de tipo o de familia de unidad: primero hay que quitarlo de las presentaciones que lo usan, la misma regla que para los insumos de una receta.

No se puede borrar la **última** presentación de un producto: sería el error `PRODUCT_PRESENTATION_REQUIRED` (422). Todo producto necesita al menos una forma de venderse.

La capacidad mensual de cada presentación se carga en este formulario. El precio de venta no se carga acá: sale en Precios a partir del costo total y el recargo.

## Mermas, pérdidas y sobrantes

```text
unidades vendibles   = cantidad producida − merma − unidades no vendibles
costo directo unitario = costo directo del lote ÷ unidades vendibles
```

- **Merma del insumo:** materia prima descartada antes o durante la elaboración.
- **Pérdida durante la producción:** su costo se reparte entre las unidades que sí se venden.
- **Pérdida posterior:** producto terminado que se descarta después. Se registra como pérdida del período y **no modifica retroactivamente** el costo del lote original.
- **Sobrante aprovechable:** puede convertirse en insumo de otro producto. Conserva el costo unitario que tenía, se descuenta del stock de origen y al lote derivado se le suman **solo los costos adicionales de transformación**. Ambos movimientos quedan vinculados.

```text
costo transferido           = cantidad reutilizada × costo unitario registrado del origen
costo total del lote derivado = costo transferido + costos adicionales de transformación
```

Si esta sección llega a implementarse, el sistema debe impedir reutilizar más de lo disponible, transferir el precio de venta en lugar del costo, usar la misma unidad en dos lotes derivados, crear un lote derivado con cantidad cero y romper el vínculo con el origen. Estas reglas son una **propuesta documentada**, no una decisión en alcance: su implementación está diferida a largo plazo y requiere acuerdo previo con el equipo.

## Ciclo de vida

Productos y recetas se editan y se borran siempre. Borrar es **definitivo para el usuario**: el producto deja de mostrarse y de entrar en los cálculos, y no hay forma de restaurarlo. Internamente el registro se conserva marcado como inactivo, así que las fotos cerradas no se afectan. Sacar un producto del cálculo sin borrarlo (desactivarlo) es una mejora diferida.

## Precisión

Los importes se calculan con fracciones exactas y se redondean recién al salir del motor (`ROUND_HALF_UP`, 2 decimales). Los valores exactos se conservan como par `numerator`/`denominator` para cualquier cálculo posterior; no se reconstruyen desde el importe mostrado.

## Decisiones aplicables

Todas las reglas de este flujo están decididas y explicadas arriba: rendimiento único, renglón sin modo de compra, capacidad en las presentaciones, recálculo en vivo, validaciones, protección de recetas, borrado lógico y presentaciones. Los puntos que siguen abiertos son los que aún no tienen regla.
