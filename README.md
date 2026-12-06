# 🧮 Numora — Budget Calculator

MVP de la Fase 1 de una calculadora inteligente para **costos, precios y análisis de punto de equilibrio** (`Costos / Precios / Punto de Equilibrio`).

El **borrador del cálculo** de la Fase 1 se persiste **solo en el servidor**, con sesión obligatoria: vive en las tablas de `lib/db` y se guarda al confirmar cada paso. Ver ADR 02.

## 📂 Guías por directorio

Cada sección del código tiene su propia guía en un `AGENTS.md`, para que tanto las personas como los agentes de IA la encuentren al explorar el directorio. Cada guía indica qué rol (Frontend / Backend) toca ese directorio y qué reglas aplican.

| Guía | Contenido | Dueño |
| --- | --- | --- |
| [`lib/AGENTS.md`](lib/AGENTS.md) | Mapa de los módulos de dominio, frontera Frontend/Backend, reglas y checklist de cambios en `lib/` | Backend (Frontend consume) |
| [`lib/errors/AGENTS.md`](lib/errors/AGENTS.md) | Manejo centralizado de errores: catálogo, `AppError`, adaptadores de rutas y actions, convención de códigos | Backend (Frontend consume) |
| [`lib/db/AGENTS.md`](lib/db/AGENTS.md) | Persistencia en servidor con Drizzle: reglas de esquema, migraciones y flujo de escritura | Backend |
| [`lib/schemas/AGENTS.md`](lib/schemas/AGENTS.md) | Contratos Zod, campos compartidos y convenciones de validación y tests | Según la guía vigente |
| [`docs/README.md`](docs/README.md) | Cómo se escriben las docs: tipos, forma de una decisión de negocio y qué referencias no van | Producto (reglas) / Backend (docs técnicas) |

---

## 1. 🛠️ Tecnologías utilizadas

Stack del proyecto:

| Tecnología | Versión | Propósito |
| --- | --- | --- |
| Next.js | 16.3.5 | Framework fullstack (App Router), despliegue único en Vercel |
| React | 19.2.8 | Renderizado de UI |
| Tailwind CSS | 4 (`@tailwindcss/postcss`) | Estilos mediante el plugin de PostCSS |
| TypeScript | 5, `strict`, `target ES2017`, alias `@/*` | Seguridad de tipos; `@/` apunta a la raíz del repositorio |
| ESLint | 9 + `eslint-config-next` | Linting (reglas de Next.js) |

Scripts disponibles:

| Script | Comando |
| --- | --- |
| Servidor de desarrollo | `bun run dev` |
| Build de producción | `bun run build` |
| Inicio en producción | `bun run start` |
| Lint | `bun run lint` |
| Tests unitarios | `bun run test` (convenciones en [`TEST.md`](TEST.md)) |
| Tests de integración (Supabase local) | `bun run e2e:up` · `bun run test:int` |
| Typecheck | `bun run typecheck` |
| E2E (Supabase local) | `bun run e2e:up` · `bun run test:e2e` · `bun run e2e:down` |

Dependencias clave:

- **`decimal.js`:** aritmética decimal con precisión y redondeo configurables para los cálculos monetarios de `lib/money` y `lib/calc`.
- **`server-only`:** marca módulos exclusivos del servidor; Next.js detecta como error su importación desde componentes de cliente.
- **`zod` + `react-hook-form`:** validación como fuente única; RHF para los formularios.
- **`@supabase/ssr` + Supabase Auth:** sesión, login, signup y recuperación de contraseña. Ver `lib/supabase/`.
- **`drizzle-orm`:** acceso a la base con tipos. El esquema vive en `lib/db/<dominio>/table.ts` (ver `lib/db/AGENTS.md`).
- **`ai` + `@ai-sdk/amazon-bedrock`:** el asistente de ayuda llama a un perfil de inferencia de Bedrock. El panel no importa estas librerías. Ver [docs/dependencies/ai-sdk.md](docs/dependencies/ai-sdk.md).

> [!NOTE]
> La suite de tests corre con `environment: "node"` en `vitest.config.mts`. **No hay `jsdom` ni `@testing-library/*` instalados**, así que los componentes de React no se unit-testean: las reglas se testean en `lib/schemas` y `lib/services`, y la integración se verifica a mano en dev. Agregar esas librerías es un cambio de tooling del repo, no de un ticket de feature.

---

## 2. 🏛️ Arquitectura a seguir

Estas decisiones corresponden al acuerdo de equipo. Resumen a continuación.

### Despliegue

- **Monorepo fullstack con Next.js, un solo despliegue en Vercel.** No existe un repositorio de backend separado ni un despliegue de backend independiente.
- **App Router no es un backend.** El navegador habla con el servidor mediante Server Actions (`app/<feature>/actions.ts`, una por feature). La excepción es el asistente de ayuda (`app/api/help`), un Route Handler delgado que transmite la respuesta. Si se agregan otras rutas, son bordes HTTP delgados (parsear/validar/delegar), no una capa de servicios.

### Estilo de software

- **Clean pragmático / Hexagonal lite, sin capa de aplicación en el MVP.**
- Dirección de dependencias (una sola dirección):

```text
app -> components -> lib/calc
```

- `lib/calc`, `lib/money`, `lib/schemas`: dominio puro y universal. Sin APIs exclusivas del servidor, sin APIs exclusivas del navegador, sin I/O.
- La infraestructura (p. ej. `lib/db/`, con `import "server-only"` en su cliente `lib/db/client.ts`) es **solo de servidor** y nunca se importa desde componentes de cliente.

### Estructura objetivo (construir hacia esto, no inventar árboles paralelos)

```text
app/
  (calculator)/          # asistente guiado: paso-1, paso-2, resultados
  auth/              # confirmar email
  dashboard/         # destino tras login
  profile/
  login/  signup/  reset-password/  update-password/
    actions.ts       # Server Action por feature
proxy.ts             # refresh de sesión Supabase en cada request (no bloquea; ver lib/supabase/proxy)
components/
  charts/  forms/  ui/  calculator/
lib/
  calc/          # pure domain math (costs, pricing, break-even)
  money/         # parseARS y formatARS
  schemas/       # THE single Zod source of truth (auth/, calculator-setup/, business/; field rules in <contract>/fields.ts)
  services/      # lógica de negocio del servidor (transport-agnostic), usada por las Server Actions
  supabase/      # clientes Supabase por runtime (proxy, rsc) — server-only
  types/         # tipos compartidos (p. ej. FormState)
  store/         # estado de interfaz en el cliente (no persiste el cálculo, ver ADR 02)
  errors/        # catálogo central de errores + adaptadores de route y action
  auth/          # guard de sesión para Server Components (requireUser)
  db/            # esquema Drizzle, cliente getDrizzleClient() y reglas de escritura en servidor
tests/
  support/       # entorno de .env.test, cliente Admin y factories (integración + E2E)
  e2e/           # Playwright + Supabase local (auth; la Data API pública está cerrada, ver lib/db/AGENTS.md)
```

**Los tests unitarios y de integración están co-localizados** junto a su módulo (`catalog.test.ts` al lado de `catalog.ts`). Las convenciones de testing están en [`TEST.md`](TEST.md). La policy de review es 400 líneas por PR.

### Contratos (vinculantes)

1. **Fuente única con Zod.** Las reglas de validación y sus mensajes viven una sola vez en `lib/schemas/<contrato>/fields.ts`. React Hook Form (cliente) las consume a través del contrato del formulario; el servidor, a través de `lib/db/<dominio>/validation.ts`. **Parsear en el borde**: la validación del servidor vive una sola vez en el servicio de `lib/services` (cubre ambas puertas); cada puerta le pasa la entrada cruda.
2. **Regla fetch-vs-import:**
   - Lógica pura (`lib/calc`, `lib/money`, `lib/schemas`) y servicios (`lib/services`) → `import` directo. Sin HTTP involucrado.
   - Componente de cliente → API (`app/api/*`, si existiera) → **solo mediante `fetch`**. Nunca importar `route.ts`.
   - Mutaciones de formularios propios → Server Actions (se importan, no se hace `fetch`). Las actions **no** hacen `fetch` a las propias rutas: llaman al servicio de `lib/` directo.
   - Los Server Components leen la persistencia mediante los servicios de `lib/services` (que usan `lib/db` por dentro), nunca importando `lib/db` ni con `fetch` interno a su propia API.
   - Consumidores externos (app nativa, webhooks, terceros) → Route Handlers (contrato HTTP estable). Hoy no hay ninguno; ver [Login y acceso](docs/flujos/02-login-y-acceso.md) para cómo agregarlos. Una PWA no los necesita.
3. **El dominio se mantiene universal.** Nada en `lib/calc`, `lib/money`, `lib/schemas` puede usar APIs de servidor de Node/Next ni `window`/`localStorage`.
4. **La infraestructura permanece en el servidor.** `lib/db/` (su cliente, `lib/db/client.ts`, importa `server-only`) y todo lo que toque secretos o Supabase nunca se importan desde el cliente.
5. **Los gráficos son solo de cliente.** Cada componente de gráficos usa `'use client'` más `dynamic(..., { ssr: false })`.

> [!IMPORTANT]
> La validación en el cliente es UX, nunca seguridad: todo formulario validado en el cliente debe revalidarse con el mismo esquema Zod en el servidor.

### Dónde va cada cosa

| Responsabilidad | Ubicación |
| --- | --- |
| Páginas del assistant (calculator) | `app/(calculator)/paso-1`, `paso-2`, `resultados` |
| Borde HTTP (adaptar + delegar, sin lógica) | `app/api/*` — hoy no existe; solo para consumidores externos (ver [Login y acceso](docs/flujos/02-login-y-acceso.md)) |
| Server Actions de formularios propios | `app/<feature>/actions.ts` (colocadas por feature) |
| Lógica de negocio del servidor | `lib/services` (server-only; recibe valores, devuelve datos planos) |
| Clientes Supabase por runtime | `lib/supabase` (server-only) |
| Tipos compartidos | `lib/types` (p. ej. `FormState`) |
| UI del asistente, gráficos, primitivas | `components/calculator`, `components/charts`, `components/ui` |
| Matemática pura / dinero / esquemas | `lib/calc`, `lib/money`, `lib/schemas` |
| Persistencia del cálculo (borrador) | `lib/db/` (server-only, Drizzle), accedida solo desde `lib/services` — ver ADR 02 |
| Estado de interfaz en el cliente (no persiste el cálculo) | `lib/store` |
| Pruebas unitarias | co-locadas con el módulo (`<modulo>.test.ts`), se corren con `bun run test`; convenciones en [`TEST.md`](TEST.md) |
| Pruebas de integración | co-locadas con el módulo (`<modulo>.int.test.ts`), contra Supabase local; se corren con `bun run test:int` |
| Pruebas e2e | `tests/e2e` (Playwright contra Supabase local) |
| Soporte compartido de tests | `tests/support` (entorno de `.env.test`, cliente Admin de Supabase y factories) |
| Quién es dueño de qué en `lib/` | [`lib/AGENTS.md`](lib/AGENTS.md) — "Frontera de responsabilidad" |

### Prohibido

- **Secretos en código de cliente.** Sin claves de servicio, sin service role de Supabase, sin variables de entorno privadas en ningún componente de cliente ni en nada que estos importen.
- **Validación solo en el cliente.** Todo formulario validado en el cliente debe revalidarse con el mismo esquema Zod en el Route Handler / Server Action. La validación del cliente es UX, nunca seguridad.
- **Importar `route.ts`.** Los Route Handlers se alcanzan por HTTP (`fetch`) desde el cliente, nunca con `import`.
- **Llamar a la propia API con `fetch` desde el servidor.** Server Components y Server Actions llaman a `lib/` directo, nunca a sus propias rutas (vuelta HTTP de más).
- **I/O o APIs de plataforma en código de dominio.** `lib/calc`, `lib/money`, `lib/schemas` se mantienen puros y universales.
- **Lógica de negocio dentro de Route Handlers o actions.** Va en `lib/services` (acuerdo de equipo vigente: capa `services/` aprobada para lógica compartida entre actions y routes).

---

## 3. 🚀 Primeros pasos

Prerrequisitos: [Bun](https://bun.sh) 1.4.2+ (gestor de paquetes) y Node.js 24 LTS (runtime). La versión de Bun está fijada en `package.json` (`packageManager`) y la de Node en `.nvmrc` (con [nvm](https://github.com/nvm-sh/nvm): `nvm install && nvm use`).

```bash
bun install
bun run dev
```

Abrir [http://localhost:3000](http://localhost:3000).

Otros comandos:

```bash
bun run build   # production build (must pass before merging)
bun run start   # serve the production build
bun run lint    # ESLint with eslint-config-next
bun run typecheck  # genera los tipos de Next y verifica TypeScript sin build
```

> [!NOTE]
> Este proyecto usa **Bun como gestor de paquetes** (`bun.lock` es la única fuente de verdad; no usar `npm install`). El bundler sigue siendo Turbopack (default de Next.js 16) y el runtime sigue siendo Node.js.

> [!NOTE]
> No incluir secretos en los commits. Las variables de entorno de Supabase son **solo de servidor**; nunca en componentes de cliente ni en nada que estos importen. Ver `.env.example` y la sección de contratos.

### Inicio de sesión con Google

El botón "Continuar con Google" (login y registro) usa Supabase Auth con PKCE: la action `components/auth/google-sign-in-action.ts` pide la URL de Google y `app/auth/callback` canjea el `code` por la sesión. El Client ID y el secreto viven en Supabase, no en la app: Vercel no necesita variables nuevas, solo `SITE_URL` en cada entorno.

1. **Google Cloud Console** → Google Auth Platform: pantalla de consentimiento *External* con los scopes `openid`, `email` y `profile`. Publicala para que entre cualquier cuenta (en *Testing* solo entran los usuarios de prueba).
2. **Clients → Create client → Web application**:
   - *Authorized JavaScript origins*: el dominio de producción y `http://localhost:3000`.
   - *Authorized redirect URIs*: el callback de Supabase, `https://<project-ref>.supabase.co/auth/v1/callback` (y `http://127.0.0.1:54321/auth/v1/callback` para Supabase local).
3. **Supabase Dashboard** → Authentication → Providers → Google: activalo con el Client ID y el secreto.
4. **Supabase Dashboard** → Authentication → URL Configuration → Redirect URLs: agregá `https://<dominio>/auth/callback` y, para los previews de Vercel, `https://*-<team>.vercel.app/**`.
5. **Supabase local** (opcional): exportá `SUPABASE_AUTH_EXTERNAL_GOOGLE_CLIENT_ID` y `SUPABASE_AUTH_EXTERNAL_GOOGLE_SECRET`, poné `enabled = true` en `[auth.external.google]` de `supabase/config.toml` (sin commitearlo) y reiniciá con `bun run supabase:start`.

Si alguien ya tiene cuenta confirmada con el mismo email, Supabase vincula la identidad de Google a esa cuenta. El trigger `handle_new_user` toma el nombre de `full_name` / `name` cuando no hay `display_name`.

### Tests end-to-end (Playwright + Supabase local)

Los tests E2E corren contra un Supabase local en Docker (con Mailpit para capturar los mails de auth), nunca contra el proyecto de Supabase en la nube.

> [!NOTE]
> El workflow `E2E` corre en cada PR hacia `main`: primero `bun run lint:e2e` (rechaza tests enfocados sin necesitar servicios) y los tests Python del sanitizador, después la suite completa de Chromium contra Supabase efímero local. Usa Node 24, Bun 1.4.2 y las migraciones del repo; no usa secretos de producción y funciona también para forks. Playwright hace el build de Next una sola vez.
>
> El check `E2E Chromium` y su código de salida son la señal oficial del resultado. Si el guard falla, E2E queda omitido: eso no equivale a una suite aprobada. Los retries existentes pueden informar casos intermitentes (`flaky`); consultá el log. La configuración de checks obligatorios para merge se administra por separado en GitHub.
>
> Ante un fallo se publica por 3 días un artefacto con resumen HTML por archivo/línea y trazas depuradas de acciones, tiempos y marcas de error. Se omiten cookies, claves, tráfico de red, DOM, capturas, fuentes, logs y valores de errores; el reporte es evidencia auxiliar, no reemplaza el check. `test-results/`, `.last-run.json` y `playwright-report/` siguen ignorados: nunca se versionan ni se suben los resultados crudos.
>
> Para una ejecución manual: GitHub → Actions → E2E → Run workflow, eligiendo la rama (disponible cuando el workflow exista en la rama predeterminada). Una actualización del PR cancela su ejecución anterior.
>
> Lint general, typecheck, unitarios e integración continúan ejecutándose localmente antes de abrir o mergear un PR. También podés reproducir E2E localmente con los comandos siguientes; `forbidOnly` está siempre activo y `bun run lint:e2e` no necesita `.env.test`, Docker, Chromium ni Supabase.

Prerrequisitos, una vez por máquina:

1. Docker instalado y corriendo. En Linux, tu usuario tiene que estar en el grupo `docker` (`sudo usermod -aG docker $USER` y volver a iniciar sesión).
2. El navegador de Playwright. `bun install` instala el paquete, pero no el navegador:

   ```bash
   bun run e2e:setup
   ```

3. Copiar `.env.test.example` a `.env.test` y completar las keys `Publishable` y `Secret` que muestra `bunx supabase status`. La `Secret` solo la usa el proceso de tests (factories y fixtures); nunca llega a la app.
4. Node 24 (`package.json` engines): `nvm use` antes de correr los tests. Con Node 20, `@supabase/supabase-js` falla al no encontrar el WebSocket nativo.

Cada vez que quieras correrlos:

```bash
bun run e2e:up      # starts local Supabase and applies drizzle migrations
bun run test:int    # vitest integration project (*.int.test.ts) against local Postgres
bun run test:e2e    # builds the app and runs the specs on port 3100
bun run e2e:down    # stops the local stack (keeps the db data)
```

Si la base queda con datos basura: `bun run db:reset:local` (la vacía y vuelve a migrar).

`bun dev` usa el mismo stack local: `.env` apunta a `127.0.0.1:54321`, así que los mails de confirmación y recuperación caen en la UI de Mailpit (`http://127.0.0.1:54324`) igual que en los E2E. Levantalo con `bun run supabase:start` y aplicá las migraciones con `bun run db:migrate:local`. No hace falta apuntar a la nube para probar mails.

> [!TIP]
> Si Chromium no arranca por librerías del sistema faltantes (típico en WSL o Linux mínimo, error del estilo `error while loading shared libraries`), instalalas con `bunx playwright install --with-deps chromium` (pide `sudo`). En macOS y Windows nunca hace falta. Cuando se actualiza `@playwright/test`, volver a correr `bun run e2e:setup`.

#### Imágenes y contenedores de Supabase local

No hay `docker-compose.yml` en el repo: el CLI de Supabase (`supabase`, devDependency) es el que descarga las imágenes y crea los contenedores, según `supabase/config.toml`. No hace falta correr `docker pull` ni `docker run` a mano.

`bun run e2e:up` hace dos cosas: `supabase:start` (levantar el stack) y `db:migrate:local` (aplicar las migraciones de `drizzle/`). Migrar es idempotente: si no hay migraciones nuevas, no hace nada, así que se puede correr siempre.

- **Primera vez:** descarga las imágenes (~1–1.5 GB, tarda unos minutos), crea los contenedores y un volumen para los datos de Postgres, y aplica todas las migraciones.
- **Las veces siguientes:** las imágenes ya están, arranca en segundos y la base conserva los datos; solo se aplican las migraciones nuevas, si las hay.

El script levanta solo lo que usan los tests y excluye el resto con `-x` (studio, realtime, storage, edge-runtime, etc.). Quedan 5 contenedores, llamados `supabase_<servicio>_numora`:

| Contenedor | Servicio | Puerto local |
| --- | --- | --- |
| `supabase_db_numora` | Postgres (tablas de la app y schema `auth`) | `54322` |
| `supabase_kong_numora` | API gateway: la URL única de Supabase | `54321` |
| `supabase_auth_numora` | GoTrue: signup, login, reset, mails | detrás de kong (`/auth/v1`) |
| `supabase_rest_numora` | PostgREST: las tablas como API REST | detrás de kong (`/rest/v1`) |
| `supabase_inbucket_numora` | Mailpit: atrapa los mails de auth | `54324` (UI web) |

Comandos útiles:

```bash
bunx supabase status                  # URLs, ports and keys of the running stack
docker ps --filter name=numora  # the project's containers
bun run supabase:stop                 # stops the containers, KEEPS the db data
bunx supabase stop --no-backup        # stops them and DELETES the db volume
bun run db:reset:local                # empties the db and re-applies drizzle migrations
```

> [!NOTE]
> Conectarse a la base con un cliente (DBeaver, TablePlus, etc.): host `127.0.0.1`, puerto **`54322`**, usuario `postgres`, password `postgres`, base `postgres`, sin SSL. Son credenciales por defecto del stack local, no secretos.

> [!WARNING]
> Los servicios escuchan en `0.0.0.0`: cualquiera en tu misma red puede conectarse con esas credenciales. Bajá el stack con `bun run supabase:stop` cuando no lo uses.

Estructura de `tests/e2e/` (principio: preparar por la puerta de atrás, actuar por la de adelante; cada flujo se recorre por la UI solo en su propio spec):

```text
tests/support/        # compartido por integración y E2E (nunca importa de tests/e2e/)
  test-env.ts         # carga `.env.test` y rechaza URLs no locales
  supabase.ts         # cliente Admin de Supabase (secret key)
  factories/          # crean y borran datos vía Admin API (p. ej. user.ts)
tests/e2e/
  fixtures.ts         # `test` y `expect`; todos los specs importan de acá
  pages/              # Page Objects: los selectores viven solo acá
  helpers/            # Mailpit y login por la puerta de atrás (cookies de sesión)
  <feature>/          # specs agrupados por feature (p. ej. auth/)
  global-setup.ts
```

- Los specs piden precondiciones como fixtures: `user` (usuario confirmado que se borra al terminar el test) y `authedPage` (la `page` ya logueada como `user`). Si un spec crea datos por la UI, los registra en `cleanup` para que se borren igual.
- Para agregar una entidad nueva: sumar una factory en `tests/support/factories/` (crear y borrar) y un fixture en `fixtures.ts` que la cree antes del test y la borre en el teardown.

Notas:

- El borrador del cálculo se persiste solo en servidor (ADR 02): no guardar el cálculo en `lib/store`, `localStorage` ni IndexedDB.
