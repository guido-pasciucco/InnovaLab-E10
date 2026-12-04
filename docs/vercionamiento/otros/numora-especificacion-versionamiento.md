# Especificación inicial: sistema de versionamiento de Numora

**Estado:** borrador de diseño funcional y técnico\
**Propósito:** servir como documento de contexto para continuar el
diseño junto con un agente que tenga acceso al código fuente de Numora.\
**Alcance:** decisiones acordadas hasta el 28/11/2026. Las decisiones
pendientes están identificadas explícitamente y no deben tratarse como
requisitos aprobados.

------------------------------------------------------------------------

## 1. Objetivo del sistema

Numora necesita conservar estados históricos completos de un negocio
para que el emprendedor pueda:

-   Consultar los valores que tenía cada elemento en un momento
    determinado.
-   Consultar los resultados calculados que se obtuvieron en ese
    momento.
-   Comparar cualquier par de versiones.
-   Recuperar o consultar información anterior.
-   Comprender con qué versión de las reglas de cálculo se obtuvieron
    los resultados históricos.

El sistema debe contemplar el negocio como un conjunto relacionado. No
se busca versionar productos de manera aislada, porque los cálculos
pueden depender de otros elementos del negocio, como los gastos
indirectos y la capacidad de producción.

## 2. Contexto de Numora

Numora es un SaaS para emprendedores. Permite gestionar negocios,
insumos, productos, recetas, presentaciones y gastos; calcular costos,
precios y punto de equilibrio; y gestionar licitaciones con proveedores.

### 2.1 Stack y arquitectura conocidos

-   Next.js 16 App Router y React 19.
-   TypeScript en modo strict.
-   Bun y Node 24.
-   PostgreSQL en Supabase.
-   Drizzle ORM.
-   Supabase Auth.
-   Server Actions para mutaciones.
-   Zod y React Hook Form.
-   Vitest y Playwright.
-   Arquitectura fullstack monorepo, Clean/Hexagonal lite.
-   Dominio de cálculo separado de infraestructura.
-   `decimal.js` para aritmética exacta. No utilizar `number`/floats
    para dinero ni cantidades.
-   Tablas Drizzle en `lib/db/<dominio>/table.ts`; relaciones en
    `lib/db/relations.ts`; migraciones en `drizzle/`.

### 2.2 Aislamiento y persistencia

-   Las mutaciones y el acceso a persistencia ocurren del lado servidor.
-   Los servicios deben aplicar aislamiento por `userId` mediante
    `VerifiedUserId`.
-   Actualmente no se utiliza RLS como mecanismo de aislamiento de
    negocio.
-   Las tablas de dominio se relacionan con `profiles` o `businesses`.
-   La Data API de Supabase está cerrada; Drizzle accede mediante el rol
    configurado para el servidor.

### 2.3 Entidades relevantes conocidas

El agente que implemente o continúe el diseño debe verificar los
nombres, campos, relaciones y servicios reales en el repositorio. Esta
lista es orientativa, no sustituye la inspección del código.

-   `profiles`
-   `businesses`
-   `products`
-   `product_ingredients`
-   `presentations`
-   `presentation_packaging`
-   `supplies`
-   `business_cost_lines`
-   Entidades de licitaciones: `suppliers`, `supplier_links`,
    `supplier_invites`, `tenders`, `tender_items`, `tender_invitations`,
    `tender_offers`, `tender_awards`, `purchase_orders`,
    `purchase_order_lines`, `tender_drafts`
-   Entidades auxiliares del asistente: `help_usage`, `knowledge_chunks`

Las tablas legacy `active_calculations`, `calculations`,
`costing_setup`, `pricing_inputs`, `scenarios`, `calc_cost_lines` y
`computed_results` fueron eliminadas. No diseñar sobre ellas.

## 3. Decisiones funcionales aprobadas

### 3.1 Unidad de versionamiento

Una versión representa **el estado completo de un negocio**.

No se generan versiones individuales por producto, insumo o
presentación. La razón es conservar las relaciones y el contexto global
que influyen en los cálculos, por ejemplo, la distribución de gastos
indirectos entre productos.

### 3.2 Generación manual

-   El usuario genera una versión manualmente mediante una acción
    explícita, conceptualmente denominada «Generar versión».
-   No se crea una versión automáticamente cada vez que se edita un
    dato.
-   La generación de una versión debe capturar un estado consistente del
    negocio.

### 3.3 Contenido histórico

El objetivo es conservar tanto:

1.  Los valores de los elementos del negocio y sus relaciones.
2.  Los resultados calculados asociados a esa versión.

No alcanza con guardar únicamente resultados agregados. Debe ser posible
consultar los valores de los elementos que dieron lugar a esos
resultados.

### 3.4 Resultados y reglas de cálculo

Cada versión debe conservar los resultados calculados relevantes que se
obtuvieron al generarla, por ejemplo:

-   Costos.
-   Precios.
-   Punto de equilibrio.
-   Otros resultados de negocio que se definan durante el relevamiento
    del código.

También debe identificar la versión de la lógica/fórmula de cálculo
utilizada.

El identificador de la versión de cálculo es independiente del número de
versión del negocio.

La versión de cálculo solo debe incrementarse cuando cambie una regla de
negocio capaz de modificar los resultados. Cambios visuales, refactors u
optimizaciones sin impacto matemático no justifican una nueva versión de
cálculo.

Si en el futuro cambia una fórmula, se deberá conservar la posibilidad
de reconstruir cálculos antiguos mediante la implementación histórica
correspondiente. Un identificador como `v1` por sí solo no conserva la
fórmula.

No se ha aprobado implementar ahora un sistema complejo de
versionamiento de fórmulas.

### 3.5 Registro de modificaciones

Se busca disponer de un Change Log que registre las modificaciones
necesarias para reconstruir estados históricos.

El historial automático de modificaciones individuales no estaba dentro
del alcance inicial, pero se está reconsiderando como mecanismo para
implementar las versiones sin almacenar una fotografía completa en cada
versión.

La dirección actualmente explorada es:

-   Las tablas de negocio actuales continúan siendo la fuente de verdad.
-   Un Change Log complementario registra las modificaciones.
-   Las versiones manuales guardan un marcador que identifica hasta qué
    punto del historial representan el negocio.
-   Los estados históricos se reconstruyen aplicando los cambios hasta
    el marcador.
-   Se puede comparar cualquier par de estados reconstruidos mediante un
    Diff.

**Importante:** esta dirección todavía debe confirmarse formalmente. No
asumir que Event Sourcing está aprobado.

## 4. Alternativas conceptuales analizadas

### 4.1 Snapshot físico

Una fotografía completa del estado del negocio en el momento de generar
una versión.

Ventaja: lectura y recuperación directas.\
Desventaja: duplica gran cantidad de información y relaciones en cada
versión.

No está aprobado como mecanismo principal. Se considera posible
optimización futura.

### 4.2 Change Log

Registro complementario de las modificaciones realizadas sobre las
tablas de negocio. Las tablas actuales siguen siendo la fuente de
verdad.

Un Change Log bien diseñado puede permitir reconstruir estados
anteriores, siempre que registre suficiente información para representar
creaciones, modificaciones, eliminaciones y cambios en relaciones.

### 4.3 Event Sourcing

Arquitectura en la que los eventos son la fuente de verdad y el estado
actual se obtiene aplicándolos. Las tablas actuales pasarían a ser
proyecciones/read models.

Se explicó como alternativa, pero **no fue aprobada**. Implica un cambio
arquitectónico mayor y no debe adoptarse por defecto.

### 4.4 Diff

Comparación entre dos estados para identificar elementos agregados,
modificados y eliminados.

Diff no es un mecanismo de persistencia ni un historial. Puede operar
sobre snapshots o sobre estados reconstruidos desde un Change Log.

### 4.5 Dirección de diseño actualmente explorada

Change Log + marcadores manuales de versión + reconstrucción histórica +
Diff.

Los snapshots físicos podrían incorporarse más adelante como checkpoints
para reducir el costo de reconstrucción, si el volumen de historial lo
justifica.

Esta dirección es la hipótesis de trabajo más reciente, pero el diseño
de tablas, payloads, secuencias y coordinación aún está pendiente.

## 5. Registro de cambios: criterios discutidos

### 5.1 Registro por acción

La aplicación actualmente realiza, en general, acciones granulares: por
ejemplo, crear un insumo, cambiar su precio, modificar una cantidad de
ingrediente o eliminar una presentación.

El usuario considera que, por ahora, no existen operaciones habituales
que modifiquen muchos datos en una sola petición.

Por lo tanto, la opción que mejor encaja inicialmente es que cada acción
de negocio produzca su registro histórico correspondiente.

Ejemplos ilustrativos de tipos de cambio:

-   `SupplyCreated`
-   `SupplyPurchasePriceChanged`
-   `SupplyPurchaseUnitChanged`
-   `SupplyDeleted`
-   `ProductCreated`
-   `ProductYieldChanged`
-   `IngredientAdded`
-   `IngredientQuantityChanged`
-   `IngredientRemoved`
-   `BusinessCostLineCreated`
-   `BusinessCostLineAmountChanged`
-   `BusinessCostLineDeleted`

Estos nombres son ejemplos, no un catálogo aprobado. Deben definirse a
partir de las acciones reales y servicios existentes en el código.

### 5.2 Acciones que afectan varios registros

Se conversó sobre agrupar múltiples cambios pertenecientes a una misma
acción. No se considera necesario introducir esa complejidad de forma
general por ahora, dado que el usuario entiende que sus acciones
actuales son granulares.

Si una operación futura modifica varias filas relacionadas, deberá
evaluarse su atomicidad. PostgreSQL permite ejecutar las modificaciones
y los registros de historial dentro de una misma transacción, de modo
que se confirmen todos o se reviertan todos.

No se ha aprobado un modelo específico de agrupación (`operation_id`,
evento compuesto u otro).

### 5.3 Atomicidad del dato y su historial

Criterio técnico recomendado y aceptado como dirección de diseño: una
modificación de negocio y su registro correspondiente en el Change Log
deben persistirse de forma atómica.

Ejemplo conceptual:

1.  Actualizar `supplies.purchase_price`.
2.  Insertar el registro correspondiente en el Change Log.
3.  Confirmar la transacción.

Si falla cualquiera de los pasos, se revierte la transacción para evitar
que el dato cambie sin que el historial lo refleje.

La implementación debe verificar cómo se organizan actualmente los
servicios y transacciones en el repositorio.

### 5.4 Centralización de la auditoría

Se discutieron tres enfoques:

-   Cada servicio invoca explícitamente al registrador.
-   Un wrapper/capa común envuelve las operaciones.
-   Interceptores del ORM o triggers de PostgreSQL detectan cambios.

El usuario manifestó interés en arquitecturas que centralicen
responsabilidades para reducir repetición y ruido en el código. Sin
embargo, pidió dejar de lado esa última discusión por ahora.

**No tomar una decisión de implementación sobre centralización,
wrappers, interceptores o triggers.** Queda pendiente para una etapa
posterior.

## 6. Bloqueo durante el registro de cambios y la generación de versiones

### 6.1 Decisión aprobada

Por ahora, **no se permite generar una versión mientras existan procesos
de registro de modificaciones en curso para ese negocio**.

El comportamiento esperado:

1.  Comienza una operación que modifica datos y registra el cambio.
2.  Mientras la operación de registro está en curso, la opción de
    generar versión permanece inhabilitada.
3.  Cuando el servidor termina correctamente de persistir los datos y el
    registro histórico, se puede volver a habilitar.
4.  Si falla el registro, no se debe permitir generar una versión
    mientras exista inconsistencia o una operación pendiente de
    resolver.

### 6.2 Alcance del bloqueo

-   El bloqueo es por negocio, no global para todos los usuarios.
-   Debe hacerse cumplir en el servidor/base de datos, no solamente
    mediante el estado visual del botón.
-   No se debe confiar únicamente en un booleano del frontend.
-   La generación de versiones debe verificar la condición de bloqueo de
    forma segura, contemplando solicitudes concurrentes.

### 6.3 Sin cola por ahora

El usuario aclaró expresamente que, en esta primera etapa:

-   No se debe encolar la solicitud de versionamiento.
-   No se debe esperar automáticamente a que termine el registro para
    ejecutar luego la generación.
-   Si hay procesos de registro en curso, la acción de generar versión
    simplemente no se permite.
-   Una cola/worker que procese solicitudes pendientes podría evaluarse
    en el futuro, pero queda fuera del alcance actual.

La coordinación técnica exacta (bloqueo transaccional, advisory lock,
fila de control u otro mecanismo) todavía no está decidida. Debe
evaluarse con el esquema y la infraestructura reales.

## 7. Requisitos de consistencia y reconstrucción

El diseño deberá garantizar, como mínimo:

-   Orden inequívoco de los cambios dentro de cada negocio.
-   Registro de creaciones, modificaciones y eliminaciones.
-   Registro suficiente para reconstruir valores anteriores y
    posteriores.
-   Conservación de relaciones entre entidades.
-   Una versión debe apuntar a un límite consistente del historial.
-   No se debe generar una versión en medio de una operación de
    registro.
-   Las operaciones concurrentes no deben producir secuencias ambiguas
    ni versiones parciales.
-   Los registros históricos deben ser inmutables en el sentido de no
    sobrescribir silenciosamente el pasado. La política de correcciones
    debe diseñarse.
-   Debe conservarse el aislamiento entre negocios y usuarios.
-   Los valores monetarios y cantidades deben conservar precisión
    decimal; no utilizar floats para reconstrucción ni cálculos.
-   Los resultados guardados en una versión deben conservar la versión
    de cálculo utilizada.

## 8. Decisiones pendientes

Las siguientes cuestiones no deben darse por resueltas:

1.  **Mecanismo histórico definitivo:** confirmar formalmente Change
    Log + marcadores, frente a otras alternativas.
2.  **Estructura del Change Log:** columnas, payload, formato de valores
    anteriores/nuevos y tipos de operación.
3.  **Orden/secuencia:** definir cómo se asigna un orden confiable por
    negocio y cómo se evitan conflictos concurrentes.
4.  **Representación de versiones:** tabla/entidad y campos necesarios,
    incluido el marcador del historial.
5.  **Reconstrucción:** estrategia para reconstruir un estado a partir
    del estado inicial y los cambios registrados.
6.  **Baseline inicial:** determinar si se inicia el historial desde un
    estado vacío o si se importa un estado existente. No hay datos
    reales en uso y la base puede modificarse libremente; el baseline
    puede definirse sin una migración de datos productivos.
7.  **Resultados calculados:** determinar qué resultados se guardan, su
    estructura y el momento exacto de cálculo.
8.  **Diff:** definir granularidad y presentación de diferencias.
9.  **Centralización de auditoría:** decidir entre invocación explícita,
    wrapper, interceptores o triggers. El usuario quiere evitar
    repetición, pero pidió posponer esta discusión.
10. **Concurrencia y bloqueo:** seleccionar el mecanismo técnico que
    garantice que no se pueda generar una versión mientras se registran
    cambios.
11. **Errores y reintentos:** definir cómo se recupera una operación
    fallida, sin introducir una cola de versionamiento en esta etapa.
12. **Evolución del formato histórico:** definir cómo se interpretarán
    payloads antiguos si cambia el modelo de datos.

**Actualización del 29/11/2026 (fase 2):** se resolvió el alcance del
versionamiento: solo lo relacionado al cálculo de costos, sin licitaciones
ni proveedores. Se adoptó la reconstrucción desde el change log como
mecanismo, aceptando el costo de completar la cobertura y ordenar el
historial. Se acepta también que los resultados se recalculen al mostrar
una versión, sin conservar la fórmula original por ahora. El detalle y las
decisiones restantes están en [la fase 2](../fases/fase-2-versiones-y-recuperacion.md).

## 9. Fuera de alcance por ahora

-   Event Sourcing completo.
-   Snapshots físicos como mecanismo principal.
-   Cola de solicitudes de versionamiento.
-   Reintentos automáticos de generación de versiones.
-   Sistema complejo de versionamiento de fórmulas.
-   Registro automático de cualquier operación SQL sin una decisión
    explícita sobre cobertura y contexto.
-   Operaciones masivas/compuestas como requisito general.
-   Implementar o modificar código antes de revisar el repositorio y
    cerrar el diseño.

## 10. Instrucciones para el agente que continúe el trabajo

Este documento describe decisiones funcionales y una dirección de
diseño; no es una especificación de implementación cerrada.

El agente debe:

1.  Leer este documento completo.
2.  Inspeccionar el repositorio real antes de proponer nombres de
    servicios, tablas o archivos.
3.  Verificar las entidades, relaciones, Server Actions, servicios,
    transacciones y convenciones existentes.
4.  Distinguir las decisiones aprobadas de las pendientes.
5.  No asumir que los nombres de eventos de ejemplo son definitivos.
6.  No adoptar Event Sourcing ni introducir snapshots físicos sin una
    decisión explícita.
7.  No introducir colas para generar versiones en esta etapa.
8.  No modificar código ni migraciones hasta que el usuario apruebe el
    diseño correspondiente.
9.  Explicar las alternativas y sus consecuencias con ejemplos de
    Numora.
10. Avanzar una decisión conceptual por vez y mantener actualizada esta
    especificación cuando se aprueben cambios.

### Principio rector

El objetivo es conservar estados históricos completos y comparables del
negocio, con resultados calculados reproducibles, sin adoptar
complejidad arquitectónica que todavía no sea necesaria.
