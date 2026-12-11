# lib/ — Lógica y contratos del dominio

Todo lo que no es UI vive acá. Si es un cálculo, una validación o un tipo del negocio, va en `lib/`; si renderiza algo, va en `app/` o `components/`.

## Quién toca este directorio

| Rol | Qué hace en `lib/` |
| --- | --- |
| **Backend** | Dueño. Escribe y modifica todos los módulos salvo `store/` y los contratos de formulario de `schemas/` (ver "Frontera de responsabilidad"). Incluye `schemas/<contrato>/fields.ts`, que alimenta la validación del servidor. |
| **Frontend** | Dueño de `store/` y de los contratos de formulario de `schemas/`. Fuera de ahí consume: importa `calc/`, `money/` y `types/` desde `components/`, `app/` y `store/`. Propone cambios a las reglas y mensajes de `schemas/<contrato>/fields.ts` por PR revisado por Backend. |

Guías de submódulos: [`schemas/AGENTS.md`](schemas/AGENTS.md), [`errors/AGENTS.md`](errors/AGENTS.md) y [`db/AGENTS.md`](db/AGENTS.md).

Guías de testing: la compartida del repo, [`../TEST.md`](../TEST.md), y la sección [Tests](#tests) de esta guía.

## Mapa rápido

La columna **Dueño** indica qué rol del equipo es responsable del módulo (ver "Frontera de responsabilidad" más abajo).

| Módulo | Rol | Estado | Dueño |
| --- | --- | --- | --- |
| `auth/` | Guards de sesión para Server Components (`requireUser`) — solo servidor | Activa | Backend |
| `calc/` | Motor de cálculo: funciones puras (entra config + costos, salen resultados) | Activa | **Backend** |
| `money/` | Aritmética decimal exacta con `decimal.js` | Esqueleto | **Backend** |
| `schemas/` | Reglas de campo en `<contrato>/fields.ts` (las consumen el formulario y la base) y contratos Zod del formulario; el servidor valida con `db/<dominio>/validation.ts` (ver `schemas/AGENTS.md`) | Activa (`auth/`, `calculator-setup/`) | **Backend** (`fields.ts`, Frontend propone) / **Frontend** (contratos) |
| `store/` | Estado de interfaz en el cliente. **No** persiste el cálculo: el borrador vive en servidor | Esqueleto | **Frontend** (nota 4) |
| `errors/` | Manejo centralizado de errores: catálogo, `AppError` y adaptadores `handleRouteErrors`/`handleActionErrors` (ver `errors/AGENTS.md`) | Activa | **Backend** (adaptadores de transporte) |
| `db.ts` | Placeholder `server-only` | Temporal | Backend |
| `db/` | Persistencia en servidor (Drizzle): tablas, migraciones y cliente `getDrizzleClient()`; la consumen los servicios de `services/` | Activa | Backend |
| `services/` | Lógica de negocio del servidor compartida por Server Actions y Route Handlers (transport-agnostic: recibe valores, devuelve datos planos) | Nueva (acuerdo vigente) | Backend |
| `pagination.ts` | Convención de paginación de listados: parser de `searchParams`, contrato Zod, tipo `Paginated`, última página y hrefs de prev/next. Puro, sin Next ni Drizzle | Activa | Backend |
| `search.ts` | Normalización del término de búsqueda de listados (acentos, mayúsculas, largo máximo) y escape de LIKE. Puro, sin Next ni Drizzle | Activa | Backend |
| `knowledge/` | Fragmentado puro de la documentación para la búsqueda del agente. No toca la base ni la red | Activa | Backend |
| `analyst/` | Validador del SQL que escribe el agente y lista de vistas permitidas del esquema `analyst`. Función pura sobre el parser real de PostgreSQL: no toca la base | Activa | Backend |
| `supabase/` | Clientes Supabase por runtime (`proxy`, `rsc`) — solo servidor | Activa | Backend |
| `types/` | Tipos compartidos (p. ej. `FormState` del estado de forms) | Activa | **Backend** (si son del dominio) |
| `help/` | Asistente de ayuda: configuración, texto de apoyo y pedido al modelo. No lee el cálculo | Activa | **Backend** |

## Frontera de responsabilidad

> **Regla de una línea: en `lib/` va todo lo que es cálculo, validación o regla de negocio, y su dueño es Backend. Las excepciones son `lib/store/` (Frontend, nota 4) y los contratos de formulario de `lib/schemas/` (Frontend, nota 2). Fuera de `lib/`, `app/` y `components/` son de Frontend.**

| Zona | Dueño |
| --- | --- |
| `lib/calc/`, `lib/money/`, `lib/services/`, `lib/db/`, `lib/errors/`, `lib/types/`, `lib/auth/`, `lib/supabase/` | **Backend** |
| `lib/schemas/<contrato>/fields.ts` | **Backend** (Frontend propone cambios por PR) — ver la nota 2 |
| `lib/schemas/<contrato>/<contrato>.ts` | **Frontend** — ver la nota 2 |
| `lib/store/` | **Frontend** — ver la nota 4 |
| `app/`, `components/` | **Frontend** |

Tres aclaraciones que evitan las confusiones más comunes:

1. **Dominio no es servidor.** `calc/` y `money/` son código puro: se testean sin renderizar nada y pueden ejecutarse en el navegador, en un Server Action o en un script. Que Backend sea su dueño **no** implica que corran en un servidor: lo que define es quién escribe la fórmula. Dónde se guarda el borrador es otra decisión, y ya está tomada: solo en servidor.
2. **Una regla, dos consumidores.** La REGLA (qué es válido, qué mensaje ve el usuario) vive una sola vez en `schemas/<contrato>/fields.ts`. Su dueño es Backend, porque alimenta la validación del servidor; Frontend propone cambios de reglas o mensajes por PR revisado por Backend. La consumen dos schemas: el contrato del formulario (`schemas/<contrato>/<contrato>.ts`, de Frontend, solo para el formulario) y `db/<dominio>/validation.ts` (de Backend, la validación del servidor). Los servicios nunca validan con el contrato del formulario. Si el formulario y el schema discrepan, **la regla gana**: se arregla en `fields.ts`, nunca el mensaje en el JSX.
3. **Esto difiere del plan de sprints.** El plan listaba las funciones puras del motor bajo el rol Frontend. Esa asignación se corrige acá: las fórmulas y las validaciones son dominio, no interfaz. El plan se ajusta a esta frontera.

4. **`lib/store/` es de Frontend.** Es estado de la interfaz en el cliente, no regla de negocio: consume los schemas de `lib/schemas/`, pero nunca define reglas ni mensajes de validación. **No persiste el cálculo**: el borrador se guarda solo en servidor.

   La pregunta "¿librería que abstraiga estado y persistencia (`zustand`) o React Context + `useState`?" **queda sin objeto para H1 y H2**, porque el borrador no vive en el cliente. Se reabre solo si aparece una necesidad real de estado global de cliente. `zustand` **no está adoptada**.

   Lo que ya se verificó con evidencia, por si la pregunta se reabre:

   - `zustand` **no es una dependencia declarada del proyecto** y tiene cero apariciones en el repo: adoptarla es una dependencia nueva, no un default del proyecto.
   - Su middleware `persist` tiene **el mismo problema de hidratación** que cualquier estado persistido en el cliente; usarlo exigiría `skipHydration: true` + `rehydrate()` en un efecto, o sea reimplementar a mano un `hasHydrated`, pero con dependencia permanente.
   - El repo tiene **cero** `createContext`, `useContext`, `Provider` y `localStorage`: no hay precedente que empuje en ninguna dirección.

   El dueño ya está resuelto: un ticket que toca `lib/store/` se clasifica `FRONTEND`.

**Consecuencia práctica:** una issue etiquetada `FRONTEND` puede tocar `lib/store/` y los contratos de formulario de `lib/schemas/`. Una regla nueva o un mensaje nuevo va en `fields.ts`: Frontend lo propone por PR, Backend lo revisa y lo aplica también en `lib/db/<dominio>/validation.ts`. Lo que **nunca** se reparte es la fórmula: `lib/calc/` y `lib/money/` tienen un solo dueño.

## Reglas (no negociables)

1. **Dominio puro.** `calc/` y `money/` no importan React, Next ni `db/`. Se testean sin renderizar nada.
2. **Zod en el borde.** Toda entrada se valida al entrar (formulario o API). La validación del servidor vive una sola vez en el servicio (`lib/services`), que cubre Server Actions y Route Handlers; las puertas le pasan la entrada cruda. Adentro del cálculo no se valida, se calcula.
3. **Plata con `decimal.js`.** Nunca `float` para dinero o cantidades (ver `0.1 + 0.2`).
4. **Servidor queda en el servidor.** Lo marcado `server-only` (incluido `db/`) solo se importa desde Server Components, Server Actions o Route Handlers. Nunca desde un componente cliente.
5. **Fuente única.** Cada fórmula vive en un solo lugar (`lib/calc`); los tipos se infieren (`z.infer`, `$inferSelect`), no se duplican a mano.
6. **El servidor completa lo suyo.** `id`, dueño y timestamps los pone el servidor, nunca el cliente.
7. **Servicios agnósticos al transporte.** `services/` no recibe `Request` ni devuelve `Response`/status codes: recibe valores y devuelve datos planos. Ante un fallo lanzan `AppError`, sin `try/catch`; cada puerta traduce con `handleRouteErrors` (status HTTP) o `handleActionErrors` (estado del form). Ver `errors/AGENTS.md`.
8. **El dueño llega verificado.** Todo servicio con owner-scoping recibe `userId: VerifiedUserId` (`services/auth.ts`), nunca `string`. La puerta valida la sesión una vez y pasa `user.id` de `requireUser()`; el servicio no vuelve a validarla y compone con otros servicios pasando el mismo id. Sólo castean a `VerifiedUserId` `getSessionUserService`, el seed y la factory de tests.

## Paginación de listados

Convención vigente. Aplica a toda vista que muestre una lista; la implementación de referencia es `/supplies` (`listSuppliesService` en `services/supply-list.ts`), el resto se migra en tickets separados.

- **URL como fuente de verdad.** `?page=1&pageSize=20`, más los filtros de cada lista (`?kind=packaging&q=kraft`). `searchParams` es una `Promise` en Server Components (Next 16): la página la espera, normaliza y llama al servicio. No hay estado de paginación ni de filtros en el cliente; los links hacen que la página sea compartible y sobreviva a back/forward.
- **Un solo helper.** `lib/pagination.ts` define `parsePaginationParams`, `paginationSchema`, `toPaginated`, `paginationHref` (prev/next, conserva filtros) y `filterHref` (cambia un filtro y vuelve a la página 1). `page` va de 1 a 10.000 y `pageSize` de 1 a 100 (default 20). Los valores ausentes, inválidos, negativos, fraccionarios, repetidos de forma ambigua o fuera de rango se normalizan al default: una URL rara nunca rompe la consulta, el `offset` queda acotado y `pageSize` jamás queda sin límite. `lastPageFor(total, pageSize)` da la última página con filas.
- **Servicios.** Reciben `PaginationParams` (más los filtros de la lista) además del `userId` verificado, validan con `paginationSchema`, aplican **todos los filtros antes del `limit`**, consultan con `.orderBy(createdAt, id).limit(pageSize + 1).offset(offset)` y devuelven `Paginated<T>`. El `+1` revela si hay más página sin un `count(*)`. El conteo filtrado se pide solo cuando una página posterior a la primera vuelve vacía (se borró su última fila o la URL quedó vieja): la página redirige a `min(lastPageFor(total), page - 1)`, que siempre retrocede y no puede entrar en loop. El orden por columna única o compuesta es obligatorio para que las páginas no se solapen. Se conservan el filtro por dueño y el cliente Drizzle inyectado.
- **Búsqueda.** `lib/search.ts` define la normalización del término (`normalizeSearch`: sin acentos, en minúscula, hasta 100 caracteres), el escape de comodines (`escapeLikePattern`) y el par de cadenas de `translate` que el servicio usa sobre la columna, todo desde un solo mapa de acentos. La comparación es `lower(translate(col, …)) like '%term%' escape '\'`: no usa índices, así que vale para catálogos acotados por dueño; una lista de decenas de miles de filas necesita `pg_trgm` con un índice de expresión.
- **Frontend.** La página pasa al catálogo cliente solo los ítems de la página ya filtrada; la búsqueda y las pestañas son `<Link>`/`router.replace` que escriben en la URL, nunca un filtro sobre la página visible. El cuadro de búsqueda usa `useUrlSearchInput`: una navegación por pausa de tipeo, y el eco de una navegación vieja nunca pisa el texto nuevo. Los contadores de pestañas salen de un servicio de conteo sobre el catálogo completo del dueño (no de la página). Crear, editar o borrar revalida la ruta y respeta los filtros vigentes.
- **Fuera de una lista.** Los selectores de receta/packaging y el resumen de Inicio necesitan el catálogo completo: usan un servicio con nombre explícito (`listAllSuppliesService`), con el mismo filtro por dueño y orden. No se usa para renderizar catálogos; cuando una de esas pantallas se convierta en lista, se migra a paginación en su ticket.
- **Persistencia.** Toda tabla paginada lleva un índice compuesto por las columnas de propiedad y orden — `(business_id, created_at, id)` en insumos, porque el dueño se resuelve por negocio — generado con `bun run db:generate` (nunca editar `drizzle/` a mano).
- **Excepción.** `keyset`/`cursor` para listas de alto volumen, infinitas/"cargar más" o con inserciones y borrados frecuentes, donde `offset` puede saltar o duplicar filas. El cursor es compuesto `(createdAt, id)` porque los ids son UUIDv4; se pide `limit(pageSize + 1)` y se filtra con `or(gt(createdAt, cursor.createdAt), and(eq(createdAt, cursor.createdAt), gt(id, cursor.id)))`.

## Checklist para verificar un cambio en `lib/`

- [ ] `calc/` y `money/` no importan nada de `app/`, `components/` ni `db/`.
- [ ] Hay al menos un test que cubre el cambio, co-localizado junto al módulo (`<modulo>.test.ts`, o `<modulo>.int.test.ts` si toca la base). El test sigue [`../TEST.md`](../TEST.md) y la sección [Tests](#tests).
- [ ] Los montos usan `decimal.js`, no `number` con decimales.
- [ ] Si el cambio toca persistencia, respeta `db/AGENTS.md`.

## Tests

Reglas compartidas en [`../TEST.md`](../TEST.md). Errores: [`errors/AGENTS.md`](errors/AGENTS.md#tests); schemas: [`schemas/AGENTS.md`](schemas/AGENTS.md#tests).

| Módulo | Tipo | Cómo se aísla |
| --- | --- | --- |
| `calc/`, `money/` | Unit | Funciones puras: sin renderizar, sin mocks, sin importar `db/` |
| `services/` con cliente externo | Unit | Cliente falso **inyectado** como parámetro (`vi.fn`, sin `vi.mock`) |
| `services/` con persistencia | Integración | Postgres local real; `db` se pasa como parámetro |
| `auth/`, `supabase/` | Unit | `vi.mock` de Next/infra + `vi.stubEnv`; el módulo se importa después con `await import()` |
| `db/` (cliente) | Unit | URL falsa (`postgres()` no abre socket hasta la primera query); `vi.resetModules()` y limpiar el singleton global en `afterEach` |

- **Integración:** `<modulo>.int.test.ts`, corre con `bun run test:int`. Un cliente por archivo, creado en `beforeAll` y cerrado en `afterAll` con `db.$client.end()`.
- La factory de usuarios y `loadTestEnv` se importan desde `tests/support/`. Cada test crea su usuario, filtra por su `id` y lo borra en `afterEach`.
- El aislamiento por dueño se prueba con **dos usuarios**: B no lee ni pisa lo de A.
- Un `redirect()` se afirma por el `digest` del error de Next (`NEXT_REDIRECT;...;<destino>`).
- `server-only` se resuelve en Vitest con un alias de configuración; no lo esquives en el módulo.
- Contraseñas de prueba con `faker.internet.password(...)` en runtime, nunca un literal.
