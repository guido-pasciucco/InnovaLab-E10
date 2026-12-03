# Respuesta: reportes de testing con casos de prueba (críticos y manejo de errores)

**Fecha:** 2026-12-01
**Consulta:** "No encontré reportes de testing con casos de prueba, principalmente críticos y manejo de errores."

## Respuesta corta

Existe un documento de 19 casos de prueba manuales con casos de manejo de errores (`CALC_UNAVAILABLE`, error de servidor por campo, fallo de transporte, doble clic, aislamiento entre usuarios), pero está **diseñado y nunca ejecutado**: todos los casos están en estado "Pendiente" y el registro de evidencia está vacío. No hay otros reportes de casos de prueba ejecutados con evidencia; las validaciones QA existentes son por issue/feature, no matrices de casos críticos.

## Evidencia

- **`docs/duda/qa/casos-formulario-inicial-calculador.md`** — 19 casos manuales `CFI-01` a `CFI-19` con precondición, pasos, resultado esperado y trazabilidad:
  - Estado global declarado: "Casos diseñados — ejecución pendiente" (`:13`).
  - "Estos casos están diseñados, no ejecutados" (`:15`); la ejecución quedó pendiente hasta que el PR #135 tuviera versión definitiva.
  - Todos los casos en estado **Pendiente**; registro de evidencia vacío (`:281`, "sin ejecuciones registradas todavía").
  - Casos de manejo de errores incluidos: CFI-12 (error de servidor por campo), CFI-13 (`CALC_UNAVAILABLE`), CFI-14 (fallo de transporte), CFI-15 (doble clic), CFI-16 (aislamiento entre usuarios).
  - Rama asociada: `qa/issue-36-test-cases`.
- **Validaciones QA ejecutadas (por issue, no casos de prueba estructurados):**
  - `docs/duda/qa/issue-39-persistencia-paso-1.md` — validación GREEN con tabla de resultados (21 E2E, 102 integración, 311 unitarios).
  - `docs/duda/qa/issue-288-adaptacion-visual.md` — validación con capturas y tabla de resultados (784 unitarios + 56/56 E2E).
- **Red de seguridad automatizada:** ~270 describes unitarios, ~74 de integración, ~78 tests E2E — corren en CI por PR. Cubren caminos de error a nivel técnico, pero no constituyen un reporte de casos de prueba manuales críticos.

## Respuesta sugerida al stakeholder

> Existe un set de 19 casos de prueba manuales diseñados (incluye manejo de errores: servicio no disponible, error por campo, fallo de transporte, doble envío, aislamiento entre usuarios), pero están pendientes de ejecución: nunca se corrieron contra una versión definitiva, por lo que no hay evidencia registrada. Las validaciones de QA que sí se ejecutaron son por feature/issue (con reportes en docs/duda/qa/) y la cobertura de errores a nivel técnico la da la suite automatizada en CI. Si el alcance incluye ejecución formal de casos críticos/manuales con evidencia, es un trabajo que habría que planificar.
