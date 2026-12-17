# Sprint 00 · Iteración 0C-2 — Sesión en el frontend
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · 🟢 PR #9 mergeado el 2026-12-17 · **Issue:** #8 · **Rama:** `pedro/0c-2-sesion-frontend`, creada desde `main` después del merge de 0C-1 (PR #7)
**Referencias:** STACK §3.1, §5, §6, §7 · `.cursorrules` §2, §4, §5, §6 · RB-08 · D-15, D-24 · spec 0C-1 · `docs/design-system/digitalizatupyme_design_system.md` · `docs/mockups/digitalizatupyme_landing_page.html` (header) · perfil WEB
---

## Objetivo
Conectar por primera vez el frontend con la API: que una persona con cuenta pueda **iniciar sesión**, **mantenerla al recargar** y **cerrarla**, y que las pantallas privadas queden protegidas. Deja resuelta la base que usarán todas las pantallas: cliente HTTP, manejo de errores RFC 7807, TanStack Query y guardias de ruta.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero iniciar sesión con mi correo y contraseña desde el celular o el computador, para entrar a administrar mi tienda.
- **Como emprendedor/a**, quiero que al recargar la página o volver más tarde (dentro de 7 días) siga con mi sesión, y poder cerrarla cuando use un equipo ajeno.
- **Como emprendedor/a**, quiero mensajes claros si me equivoco de contraseña o si hice demasiados intentos, para saber qué hacer.
- **Como visitante sin sesión**, si abro un enlace a una pantalla privada quiero ir al login y, después de entrar, volver a esa pantalla.

## Alcance
**Frontend**
1. **Estructura** (STACK §5): `src/app/` con `http/` (cliente), `query.ts` (TanStack Query) y `router/` (rutas y guardias); `src/features/auth/` (`api/`, `pages/LoginPage.vue`, `composables/`, `index.ts`); store `src/stores/session.ts`. El router actual se mueve a `src/app/router/`.
2. **Cliente HTTP único** (`.cursorrules` §6), sobre `fetch`, sin dependencias nuevas:
   - base `VITE_API_BASE_URL`, JSON, `credentials: 'include'`, `Authorization: Bearer` desde el store y `x-correlation-id` en cada petición;
   - ante un **401** intenta **un solo refresh** y reintenta la petición una vez. Si varias peticiones reciben 401 a la vez, **comparten el mismo refresh** (una sola llamada a `/auth/refresh`; evita la detección de reutilización de 0C-1);
   - errores como `ApiError` tipado (RFC 7807: `status`, `title`, `detail`, `errors[]`, `correlationId`) y error de red diferenciado ("No pudimos conectar…").
3. **Store de sesión (Pinia), solo en memoria** (STACK §7): `user`, `accessToken`, `status` (`unknown` → `authenticated` / `anonymous`). Acciones `login`, `logout`, `restore` (refresh al cargar la app) y `clear`. Nada en `localStorage` ni `sessionStorage`.
4. **TanStack Query** (`@tanstack/vue-query` 5.x, D-15): `QueryClient` con reintentos solo para errores de red y 5xx (nunca 4xx), `staleTime` base y caché limpiada al cerrar sesión. `GET /auth/me` es la primera consulta.
5. **Guardias** (`.cursorrules` §5): rutas privadas con `meta.requiresAuth` y `meta.roles`. Antes de la primera navegación se espera `restore()`. Sin sesión → `/login?redirect=<ruta>` (solo rutas internas, sin redirecciones abiertas). Con sesión, `/login` lleva al destino de la decisión 2. Un rol que no corresponde → la ruta de inicio de su rol. Rutas protegidas según la decisión 4.
6. **Pantalla `/login`** según la decisión 1: correo y contraseña (`InputField`, con botón mostrar/ocultar contraseña), botón principal (`AppButton`), enlace a crear cuenta (la landing; el registro llega en 1A-1). Estados:
   - **carga** (botón deshabilitado con indicador; no se puede enviar dos veces);
   - **error** de credenciales (401: "Correo o contraseña incorrectos.") y de validación (422: errores por campo);
   - **bloqueo** (429: el `detail` de la API con los minutos que faltan);
   - **sin conexión** o error del servidor, con opción de reintentar.
   Validación en el cliente (correo y contraseña obligatorios) antes de llamar a la API. Foco en el primer campo con error; `autocomplete` correcto (`email`, `current-password`).
7. **Cerrar sesión:** botón en el placeholder del dashboard (el header y la navegación llegan en 0D-1). Llama a `/auth/logout`, limpia el store y la caché de Query y vuelve a `/login`.
8. **Sesión vencida a mitad de uso:** según la decisión 3.
9. **Mismo origen en local:** según la decisión 5.
10. **Header de la landing:** el enlace "Iniciar sesión" lleva a `/login`.

**Backend:** sin cambios de comportamiento. Si la decisión 6 lo requiere, solo un script para crear usuarios de prueba E2E.

## API consumida
| Método | Ruta | Uso |
|---|---|---|
| POST | `/api/v1/auth/login` | Pantalla de login |
| POST | `/api/v1/auth/refresh` | Al cargar la app y ante un 401 |
| POST | `/api/v1/auth/logout` | Cerrar sesión |
| GET | `/api/v1/auth/me` | Confirmar el usuario de la sesión |

## Accesibilidad y UX (`.cursorrules` §2, §4)
- WCAG 2.1 AA verificado con axe; navegación completa con teclado; `label` asociado a cada campo; errores anunciados (`aria-live`) y vinculados al campo (`aria-describedby`).
- Mobile-first; sin scroll horizontal en 390, 1440 y 1920 px; objetivos táctiles ≥ 44 px; solo tokens del sistema de diseño (`check-tokens`).
- Textos en español de Chile, tono cercano y sin tecnicismos.

## Seguridad y privacidad
- El access token vive solo en memoria; el refresh solo en la cookie `HttpOnly` (el frontend nunca la lee).
- `redirect` solo acepta rutas internas que empiezan con `/` y no con `//` (evita redirecciones abiertas).
- La contraseña nunca se guarda en el store, en logs ni en la URL; el formulario usa `POST` vía `fetch`.
- Ningún dato personal en la consola.

## Riesgos
- **Refresh en paralelo:** si dos peticiones refrescan por separado, la segunda cae en la detección de reutilización de 0C-1 y cierra todas las sesiones. Se cubre con el refresh compartido (alcance 2) y una prueba específica.
- **E2E contra la API real en la CI** alarga el job del frontend (decisión 6).
- **Parpadeo al recargar:** mientras `restore()` corre, la app no debe mostrar el login ni la pantalla privada; se muestra un estado de carga breve.

## Criterios de aceptación
1. Con credenciales válidas, `/login` lleva al destino (o a `redirect` si es una ruta interna válida) y el usuario queda en el store; con credenciales inválidas muestra "Correo o contraseña incorrectos." sin borrar el correo.
2. Tras 5 intentos fallidos, la pantalla muestra el mensaje de bloqueo con los minutos que entrega la API.
3. Al recargar una ruta privada con sesión vigente, la app recupera la sesión sin pasar por el login; sin sesión, redirige a `/login?redirect=…` y, tras entrar, vuelve a esa ruta.
4. Varias peticiones que reciben 401 a la vez disparan **un solo** `POST /auth/refresh` y todas se reintentan (prueba unitaria y E2E).
5. Cerrar sesión limpia el store y la caché, y una recarga posterior no recupera la sesión.
6. Un `redirect` externo (`https://…`, `//…`) se ignora.
7. El access token no aparece en `localStorage`, `sessionStorage` ni `document.cookie`.
8. `/login` pasa axe sin violaciones, funciona con teclado y no tiene scroll horizontal en 390 / 1440 / 1920 px (capturas en `docs/capturas/0C-2/`).
9. **Calidad:** `lint` (incluido `check-tokens`), `typecheck`, `test`, `build` y `npm audit` limpios en frontend y backend; E2E en verde; consola del navegador sin errores ni warnings inesperados; CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):** cliente HTTP (Bearer, 401 → refresh → reintento, refresh compartido en paralelo, refresh fallido, `ApiError`, red caída), store de sesión, guardias (con y sin sesión, rol, `redirect` válido e inválido), `LoginPage` (validación, estados, mostrar contraseña).
- **E2E (Playwright + axe):** login correcto e incorrecto, bloqueo, recarga con sesión, ruta privada sin sesión → login → vuelta, cerrar sesión, guardia de consola; capturas en 3 anchos.
- **En vivo:** recorrer los flujos en el navegador contra la API local y revisar consola y red.

## Fuera de alcance
- Registro con enlaces a Términos y Privacidad (1A-1); recuperación de contraseña (fuera del MVP).
- Header, navegación y layouts de la app (0D-1); dashboard real (2C-1).
- Rutas y pantallas de `admin_plataforma` (Sprint 4).

## Decisiones para aprobar
1. **Diseño de la pantalla de login** (no hay mockup):
   - **a)** **Tarjeta centrada** sobre `surface-container`, con el logotipo de la landing arriba, título "Inicia sesión", los dos campos, botón principal verde (`secondary`) y el enlace "¿No tienes cuenta? Crea tu tienda gratis". Igual en móvil y escritorio, solo cambia el ancho. *(Recomendada: simple, consistente con la landing y rápida de usar en el celular.)*
   - **b)** Pantalla dividida en escritorio: formulario a la izquierda y un panel con beneficios a la derecha (en móvil solo el formulario). Más vistosa, pero requiere contenido de marketing que hoy no existe.
2. **Adónde lleva el login cuando no hay `redirect`** (el dashboard real llega en 2C-1 y el onboarding en 1B-2):
   - **a)** **`/dashboard`** (placeholder protegido, con el botón de cerrar sesión). Cuando exista el onboarding, 1B-2 agregará la regla "si el onboarding no está completo, ir a `/onboarding`". *(Recomendada.)*
   - **b)** `/onboarding`.
3. **Sesión vencida a mitad de uso** (falla el refresh, p. ej. tras 7 días o por reutilización):
   - **a)** Limpiar la sesión y llevar a `/login?redirect=<ruta actual>` con el aviso "Tu sesión expiró. Vuelve a iniciar sesión." Lo no guardado se pierde. *(Recomendada: simple y predecible; con un access de 15 min y refresh de 7 días ocurre muy poco.)*
   - **b)** Abrir un diálogo para volver a entrar sin salir de la pantalla. Conserva lo escrito, pero exige el componente Modal y más casos de prueba.
4. **Rutas protegidas desde ya:**
   - **a)** **Todas las pantallas privadas actuales** (`/dashboard`, `/onboarding`, `/productos`, `/inventario`, `/pedidos`, `/reportes`) exigen sesión con rol `admin_tienda`; `/` y `/login` son públicas (`/design-system` sigue solo en desarrollo). *(Recomendada: la regla "autenticado por defecto" queda aplicada desde el inicio.)*
   - **b)** Solo `/dashboard`; el resto se protege en la iteración de cada pantalla.
5. **API en local:**
   - **a)** **Proxy de Vite** (`/api` → `http://localhost:3000`) y `VITE_API_BASE_URL=/api/v1`: el navegador ve un solo origen, igual que con el rewrite de Vercel en producción (D-24), sin CORS. *(Recomendada: local y producción funcionan igual.)*
   - **b)** Llamar directo a `http://localhost:3000` con CORS (como hoy).
6. **E2E contra la API real en la CI:**
   - **a)** El job del frontend levanta **PostgreSQL 17 + el backend** (migrar y arrancar) y Playwright usa la API real; los usuarios de prueba se crean por API en el setup de las pruebas. *(Recomendada: prueba la integración de verdad, incluida la cookie y el refresh; suma ~1 min al job.)*
   - **b)** E2E con la API simulada (`page.route` de Playwright): más rápido, pero no prueba la cookie ni el refresh reales; la integración solo se ve en la verificación en vivo.

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. Login en tarjeta centrada con el logotipo de la landing y botón principal verde.
2. Sin `redirect`, el login lleva a `/dashboard`.
3. Sesión vencida → `/login?redirect=<ruta>` con el aviso "Tu sesión expiró. Vuelve a iniciar sesión."
4. Todas las pantallas privadas actuales exigen sesión con rol `admin_tienda`.
5. Proxy de Vite `/api` → `localhost:3000` y `VITE_API_BASE_URL=/api/v1`.
6. E2E contra la API real: el job del frontend levanta PostgreSQL 17 y el backend.

## Resultado
Implementada el 2026-12-17 en `pedro/0c-2-sesion-frontend` (issue #8); revisión manual de Pedro OK; PR #9, aprobado y mergeado el 2026-12-17. Los 9 criterios se cumplen:

| # | Cómo se verifica |
|---|---|
| 1 | E2E `auth.spec.ts`: login correcto → `/dashboard`; contraseña incorrecta → mensaje, conserva el correo y vacía la contraseña. |
| 2 | E2E: 5 fallos y luego "Hiciste demasiados intentos. Intenta nuevamente en 1 minuto." (minutos de la API). |
| 3 | E2E: recarga con sesión sin pasar por el login; `/pedidos?estado=nuevo` sin sesión → login → vuelve a esa ruta. Regresión: las 6 rutas privadas llevan a `/login?redirect=…`. |
| 4 | Unitaria: 3 peticiones con 401 simultáneas → un solo refresh. E2E: un 401 en `/auth/me` → un refresh y reintento, sin disparar la detección de reutilización. Si el refresh falla en uso → `/login?redirect=…&expired=1` con el aviso. |
| 5 | E2E: cerrar sesión borra la cookie y una recarga de `/dashboard` vuelve al login. |
| 6 | Unitarias de `safeRedirect` (`https://…`, `//…`, `/\…` y `/login` se ignoran). |
| 7 | E2E: `localStorage`, `sessionStorage` y `document.cookie` vacíos; la cookie `dtp_refresh` es `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. |
| 8 | E2E: axe sin violaciones (vacío y con error), sin scroll horizontal y capturas `docs/capturas/0C-2/login-{1920,1440,390}.png` y `login-error-390.png`; orden de tabulación y Enter. |
| 9 | Frontend: lint + check-tokens, typecheck, 102 pruebas, build y `npm audit --omit=dev` limpios; E2E 30/30 (dos corridas seguidas). Backend: lint, typecheck y pruebas en verde. En vivo (5173 → proxy → API en 3000): redirect, login, recarga, dashboard con el nombre y cierre de sesión. |

**Ajustes durante la implementación**
- **Usuarios de E2E (6.a):** en vez de crearlos por API, `backend/scripts/e2e-users.ts` (`npm run e2e:users`) los crea o reinicia (fallos, bloqueo y sesiones) en cada corrida; se niega a correr contra una BD cuyo nombre no termine en `_test`. El registro por API no permite reiniciar el bloqueo entre corridas.
- **Límites por IP en E2E:** nueva variable `RATE_LIMIT_DISABLED=true`, que el backend solo acepta con `NODE_ENV=test`; las pruebas corren el backend en el puerto 3199 y el frontend en el 5199 contra `digitalizatupyme_test`.
- **Respuestas de error esperadas:** la guardia de consola acepta solo los 401/429 que cada prueba declara con `allowHttpErrors(...)` (p. ej. el 401 de `/auth/refresh` sin sesión).
- **Logotipo y axe:** el texto "TuPyme" en `secondary` (#10B981) no alcanza 3:1 sobre blanco; WCAG 1.4.3 exime el texto de logotipos, por eso el logotipo (`role="img"`) se excluye solo de axe. Si se prefiere cumplir igual, basta oscurecer el tono del wordmark.

**Observación:** sin sesión, la visita a `/login` o a una ruta privada intenta recuperar la sesión y Chrome anota en la consola el 401 de `/auth/refresh` ("Failed to load resource"). Es el comportamiento esperado: el navegador no puede saber si existe la cookie `HttpOnly`.
