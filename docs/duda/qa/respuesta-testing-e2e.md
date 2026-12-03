# Respuesta: testing End-to-End del producto

**Fecha:** 2026-12-01
**Consulta:** "¿Realizaron un testing End-to-End del producto? ¿Desarrollaron algún reporte del mismo?"

## Respuesta corta

Sí existe testing E2E (suite Playwright completa, ejecutada en CI en cada PR a `main`). No existe un reporte consolidado versionado, por diseño: los resultados crudos están excluidos del repo y los artefactos de CI solo se conservan ante fallos.

## Evidencia

- **Suite E2E:** Playwright (`@playwright/test`), `testDir: tests/e2e`, ~30 specs que cubren auth (signup, login, reset-password, check-email), productos, pricing, break-even, cost-distribution, licitaciones (flujo completo publicar→ofertar→cerrar→OC), marketing público, help widget y accesibilidad. Page Objects en `tests/e2e/pages`, helpers de Mailpit y sesión.
  - `package.json` — scripts `test:e2e`, `e2e:setup`, `e2e:up`, `e2e:down`.
  - `playwright.config.ts` — build de producción en `127.0.0.1:3100` contra Supabase local, `trace: retain-on-failure`, reporter JSON en CI.
- **CI:** `.github/workflows/e2e.yml` corre la suite E2E en Chromium en cada PR a `main` y en `workflow_dispatch`, contra Supabase efímero + Mailpit.
- **Ejecuciones documentadas:**
  - `docs/duda/qa/issue-288-adaptacion-visual.md` — `playwright test` → 56/56 E2E OK, más typecheck/lint/784 unit tests; incluye capturas de evidencia.
  - `docs/duda/qa/issue-39-persistencia-paso-1.md` — registro de validación: 21 casos E2E aprobados, 102 integración, 311 unitarios.
- **Por qué no hay reporte en el repo:** `playwright-report/` y `test-results/` están gitignored; en CI solo se sube un artefacto `e2e-failure-*` cuando hay fallos (conservado 3 días, sanitizado por `scripts/ci/e2e_report.py`).

## Respuesta sugerida al stakeholder

> Sí, realizamos testing E2E con Playwright (~30 specs cubriendo auth, catálogo, licitaciones, pricing y accesibilidad), ejecutado en CI en cada PR a main. No hay un reporte consolidado en el repo porque los resultados crudos están excluidos por política y los artefactos de CI solo se conservan ante fallos. La evidencia de ejecuciones está en los registros de validación por issue en `docs/duda/qa/` y en los checks del workflow E2E.
