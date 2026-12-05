# Respuesta: testing de regresión sobre el release candidate

**Fecha:** 2026-12-01
**Consulta:** "¿Realizaron un testing de regresión sobre el release candidate?"

## Respuesta corta

No existe fase de regresión sobre release candidate porque el proyecto no maneja releases formales: no hay tags, ni ramas RC, ni CHANGELOG; el deploy es continuo a Vercel por PR. La regresión se cubre de forma continua: la suite automatizada completa corre en CI en cada PR, y cada bug encontrado por QA se fija como test de regresión.

## Evidencia

- **Sin concepto de release:** `package.json` en `version: 0.1.0` sin bumps; `gh release list` vacío; cero tags en git; no hay ramas `release/` ni `rc/`; no hay CHANGELOG.
- **Deploy continuo:** `docs/flujos/despliegue.md` — preview por PR y producción por merge a `main` en Vercel. No hay fase RC documentada.
- **Regresión continua por PR:** `.github/workflows/e2e.yml` corre unitarios + integración + E2E en cada PR a `main`. `TEST.md` exige correr todo localmente antes de mergear.
- **Regresiones puntuales como tests:**
  - `tests/e2e/supplies/money-field.spec.ts` — regresión por hallazgos QA #260/#263.
  - `lib/services/t4-verifier-probe.int.test.ts`, `lib/services/change-log-scope-verifier.int.test.ts` — probes de regresión de verificaciones anteriores.
  - `docs/duda/qa/issue-39-persistencia-paso-1.md` — cinco regresiones agregadas tras un bug puntual (edición invalida confirmación, rechazo del servidor, doble submit, etc.).
- **Issues:** no existe ninguno de regresión sobre release; los issues QA son validaciones por feature/PR (ej. #361, #360 abiertos al 2026-12-01).

## Respuesta sugerida al stakeholder

> No realizamos una fase de regresión sobre release candidate porque el proyecto no maneja releases formales: no hay tags, RC ni CHANGELOG; el deploy es continuo a Vercel por PR. La regresión la cubre la suite automatizada completa (unitarios, integración y E2E) que corre en CI en cada PR, más regresiones específicas que agregamos como tests cada vez que QA encuentra un bug. Si necesitan un ciclo de release formal con regresión documentada, es un proceso que habría que definir.
