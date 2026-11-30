# Change Log — ideas y trabajo diferido

> **Qué es:** registro de conversaciones, intenciones y posibilidades que no forman parte de la implementación de la fase 1.
> **Qué no es:** una lista de requisitos aprobados. Nada de lo que aparece acá debe implementarse sin una decisión explícita.
> **Especificación vigente:** [fase 1 — change log](../fases/fase-1-change-log-especificaciones.md).

## 1. Propósito original de la fase 1

> «mas que nada de manera educativa aprender sobre change log, seria como la primera etapa de la implementacion y ver como funciona y planificar como implementarlo bien»

El objetivo era aprender el patrón con datos reales, no cerrar el diseño definitivo del versionamiento. Por eso la fase 1 se limita a registrar cambios y observarlos.

## 2. Medición para decidir snapshots después

> «creo que lo ideal seria de momento trabajar con change log, luego ver cuan pesado se vuelve a medida que apsa el tiempo e implmentar snapshot»

> «no pero me refiero que en general el usuario va cambiando pocas cosas en general por mes pero luego quere comparar en un rango mas amplio y ahi si se nota mayor diferencia»

Intención: durante la fase 1 observar filas por mes, bytes promedio por fila y latencia de la consulta de historial. Con esos números decidir si se agregan snapshots como puntos de apoyo.

**No decide:** cuándo agregarlos, cuántos ni cómo se generarán. La hipótesis es que, con pocos cambios mensuales, el log sigue siendo barato y conviene mantenerlo como detalle, usando fotos solo como checkpoints para lectura rápida. Ver [contexto general](numora-especificacion-versionamiento.md#45-dirección-de-diseño-actualmente-explorada).

## 3. Comparar dos momentos y recalcular resultados

> «una de las consultas que se me ocurren es comparar dos fotos para saber que datos cambiaron y cuanto, en ese caso cual me es mas util?»

> «me refiero para tener una diferencia entre los datos ingresados, luego se pueden recalcular los resultados y calcular las diferencias de las mismas creo yo»

Posibilidad futura: tomar dos momentos, reconstruir los inputs de cada uno con el historial, ejecutar el cálculo sobre ambos y comparar salidas.

**No decide:** la granularidad del diff, la presentación de resultados ni el momento exacto del cálculo. Esos puntos siguen pendientes en el [contexto general](numora-especificacion-versionamiento.md#8-decisiones-pendientes).

### Precaución sobre la versión del cálculo

Si los resultados se recalculan con una fórmula nueva, el resultado histórico deja de ser el que se obtuvo en su momento. Para reconstruirlo haría falta identificar qué regla estaba vigente.

Esto **no se implementa en la fase 1**. Requiere una decisión: registrar esa identificación desde el primer dato, o aceptar que los primeros registros no podrán recalcularse con la fórmula original. No se agregó un campo para eso en la tabla de la fase 1.

## 4. Centralización del registro

Se evaluaron tres caminos: llamada explícita desde cada caso de uso, un wrapper común, o interceptores del ORM y triggers de PostgreSQL. El interés en centralizar existe, pero la discusión se postergó.

La fase 1 usa llamadas explícitas. Cualquier cambio de enfoque requiere una decisión nueva; ver [contexto general](numora-especificacion-versionamiento.md#54-centralización-de-la-auditoría).

## 5. Generación de versiones y coordinación

La intención es que no se genere una versión mientras haya registros de cambios en curso para ese negocio, sin encolar la solicitud ni esperar automáticamente. El mecanismo técnico todavía no está decidido y la generación de versiones no forma parte de la fase 1. Ver [contexto general](numora-especificacion-versionamiento.md#6-bloqueo-durante-el-registro-de-cambios-y-la-generación-de-versiones).

La generación de versiones y su consulta se especifican en [fase 2](../fases/fase-2-versiones-y-recuperacion.md). El 29/11/2026 se eligió reconstruir desde el historial; el snapshot queda diferido como optimización de lectura.

## 6. Otras ideas que no son necesarias ahora

- Mostrar el historial en una pantalla de comparación: en la fase 1 alcanza con una consulta; la UI se decide más adelante.
- Agrupar operaciones que modifiquen varias entidades relacionadas: no hay operaciones habituales de ese tipo.
- Event Sourcing completo, snapshots como mecanismo principal, colas de versionamiento y reintentos automáticos: fuera de alcance. Ver [contexto general](numora-especificacion-versionamiento.md#9-fuera-de-alcance-por-ahora).

## 7. Referencias

- [Especificación de implementación de la fase 1](../fases/fase-1-change-log-especificaciones.md)
- [Contexto general del versionamiento](numora-especificacion-versionamiento.md)

---
*Nota: este archivo existe para no mezclar intenciones futuras con lo que se va a construir. Si una idea se aprueba, se saca de acá y pasa a una especificación.*
