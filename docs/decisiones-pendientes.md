# Decisiones pendientes — recolector único

Todo lo que sigue abierto en el producto, el cálculo y la ingeniería, reunido en un solo lugar. Las decisiones **ya tomadas** no se repiten acá; las resueltas durante la Fase 2 se dieron por cerradas.

Cada fila dice de dónde viene. Cuando una decisión se cierra, se saca de este archivo, se escribe en el flujo correspondiente y se registra con fecha.

## Resumen

| ID | Tema | Estado | Origen | Bloquea |
| --- | --- | --- | --- | --- |
| P-09 | Planilla #250 como oráculo de validación | Dependencia externa | Fase 2 · Bloque 3 | QA de todas las fórmulas |
| P-20 | Tratamiento de mermas y desperdicios | Diferida a largo plazo | Producto · §11 | Cálculo de recetas |
| P-22 | Qué resultados son proyecciones y cuáles son reales | Abierta | Producto · §11 | Comunicación al usuario |
| P-23 | Validar el modelo con el mentor y dos rubros distintos | Abierta | Producto · §11 | Validación del producto |
| P-24 | Desactivar un producto para el cálculo sin borrarlo | Diferida | Fase 2 · Bloque 2 | Ciclo de vida del producto |
| D-04 | Auditoría de autorización por recurso en Server Actions | Pendiente | D22 | Seguridad de acciones |
| D-05 | Regla de lint que prohíba casts a `VerifiedUserId` | Pendiente | D22 | Frontera de identidad |
| D-06 | Cache por request de `getUser` en renders | Pendiente | D22 | Rendimiento de auth |
| V-01 | Snapshots como checkpoint de lectura | Diferida, con medición previa | Versionamiento | Costo de reconstruir |
| V-02 | Comparar dos momentos y recalcular resultados | Abierta | Versionamiento | Valor del historial |
| V-03 | Versionado de la fórmula de cálculo | Diferida | Versionamiento | Reproducibilidad histórica |
| V-04 | Centralizar la auditoría: wrapper, interceptores o triggers | Pendiente | Versionamiento | Repetición de `recordChanges` |
| V-05 | Agrupar operaciones que tocan varias entidades | Pendiente | Versionamiento | Operaciones compuestas |
| V-06 | Pantalla de historial y comparación | Abierta | Versionamiento | — |
| V-07 | Restaurar el estado de una versión | Abierta | Versionamiento | — |

Las decisiones abiertas de **licitaciones** no se incluyen en este recolector.

---

## Producto y cálculo

### Bloque 3 — Costos indirectos, precio y equilibrio

- **P-09** — Sin la planilla #250 no hay oráculo para verificar ninguna fórmula. Es la dependencia de QA más importante del flujo.

### Definición conceptual del producto

- **P-20** — Tratamiento de mermas y desperdicios. Diferida: es una idea a largo plazo, no algo para implementar ahora; requiere conversación y acuerdo con el equipo antes de entrar en alcance. Las reglas de mermas quedan como propuesta documentada, no como norma vigente.
- **P-22** — Acordar qué resultados son proyecciones y cuáles pueden basarse en datos reales.
- **P-23** — Validar el modelo con el mentor y con al menos dos rubros distintos.

### Ciclo de vida del producto

- **P-24** — Desactivar un producto para que deje de entrar en el cálculo sin borrarlo, y poder volver a activarlo. Diferida: es una mejora para más adelante; hoy borrar un producto es definitivo para el usuario.

> Fuera de alcance de decisión: el formato numérico de `rendimiento` y el redondeo interno los define la implementación y no bloquean el spec.

## Desarrollo

- **D-04** — Auditar las Server Actions de `app/(business)/` (insumos, productos, licitaciones y proveedores): el `VerifiedUserId` no comprueba que un id de recurso recibido en el input pertenezca al usuario.
- **D-05** — Regla de lint que prohíba `as VerifiedUserId` fuera de `getSessionUserService` y la factory de tests.
- **D-06** — Decidir si se agrega cache por request de `getUser` en renders (layout + page). Una Server Action es otro request, así que el cache no une sus llamadas.

## Versionamiento

- **V-01** — Snapshots como checkpoint: guardar un estado completo cada tanto para reconstruir desde ahí en vez de desde el primer cambio. Diferida: primero medir filas por mes, bytes por fila y latencia de la reconstrucción, y agregarlos solo si el costo lo justifica.
- **V-02** — Comparar dos momentos: reconstruir los inputs de dos versiones, recalcular ambos resultados y mostrar la diferencia. Falta definir la granularidad del diff y cómo se presenta.
- **V-03** — Versionado de la fórmula: identificar con qué regla de cálculo se obtuvo cada resultado. Diferida: hoy se acepta que un cambio de fórmula cambie los números de una versión vieja.
- **V-04** — Centralizar la auditoría: hoy cada caso de uso llama a `recordChanges` de forma explícita. Evaluar wrapper, interceptores del ORM o triggers de PostgreSQL, sin repetir el registro en cada servicio.
- **V-05** — Agrupar operaciones que modifican varias entidades relacionadas. Hoy las acciones son granulares y no se necesita un modelo de operación compuesta.
- **V-06** — Pantalla de historial y comparación: hoy el historial solo se consulta por servicio.
- **V-07** — Restaurar el estado de una versión, no solo consultarlo.

## Cómo cerrar una decisión

1. Escribir la regla en el flujo que corresponda, sin fecha: git guarda el historial.
2. Si es una regla de negocio con identidad propia, registrar la decisión con su ID, su tipo, la regla y el porqué.
3. Sacar el ítem de este archivo y explicar la regla donde corresponda.
4. Si la decisión cambia una regla anterior, registrar qué cambió: no se reescribe la historia.
