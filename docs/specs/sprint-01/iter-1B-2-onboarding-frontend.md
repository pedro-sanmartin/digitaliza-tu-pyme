# Sprint 01 · Iteración 1B-2 — Onboarding de 4 pasos en el frontend
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #18 · **Rama:** `pedro/1b-2-onboarding-frontend`, creada desde `main` después del merge de 1B-1 (PR #17)
**Referencias:** RB-05, RB-07 · D-06, D-09, D-22 · mockup P2 (`onboarding_paso_1.html`) · `LINEAR_ESTRUCTURA` [1B-2] · spec 1B-1 (API de tienda y onboarding) · spec 0C-2 (sesión, guardias, TanStack Query) · spec 0D-1 (layout de enfoque) · STACK §6, §9 (GA4 con consentimiento) · `.cursorrules` §4 (4 estados, accesibilidad)
---

## Objetivo
Que la emprendedora recién registrada **configure su tienda en 4 pasos cortos desde el móvil**, pueda dejarlo a medias y retomarlo donde quedó, y termine con **el enlace de su vitrina listo para compartir**.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero que la app me guíe paso a paso y me diga en qué paso voy.
- **Como emprendedor/a**, quiero guardar y seguir después sin perder lo que escribí.
- **Como emprendedor/a**, quiero elegir los colores de mi tienda sin saber de diseño, o saltarme ese paso.
- **Como emprendedor/a**, quiero terminar con el enlace de mi tienda para mandarlo por WhatsApp.

## Alcance
**Frontend** (feature nueva `src/features/onboarding/`, con su API, consultas y componentes; reemplaza el placeholder `views/OnboardingView.vue`).

1. **Ruta única `/onboarding`** (decisión 1), con el layout de enfoque de 0D-1. El paso que se muestra lo decide el servidor: `GET /stores/me` → `onboardingStep` (404 → paso 1). Arriba: "Paso N de 4" con una barra de progreso accesible (`role="progressbar"`) y, desde el paso 2, "Atrás", que vuelve al paso anterior mostrando lo ya guardado (la API no retrocede el estado). No se puede ir a un paso posterior al pendiente.
2. **Botones de cada paso:** "Continuar" (guarda con `complete: true` y avanza) y "Guardar y continuar después" (guarda con `complete: false` y lleva al dashboard). Doble envío bloqueado mientras se guarda. Errores 422 asociados a cada campo (`aria-describedby`), foco al primer error; 409, red y 5xx en un aviso con `role="alert"`.
3. **Paso 1** (mockup P2): "¡Bienvenido/a a DigitalizaTuPyme!", nombre del negocio, "¿Qué vendes?" (select con los 7 rubros del mockup) y "Teléfono de contacto (WhatsApp)" con prefijo fijo +56 y la ayuda del mockup. Se valida en el cliente: nombre de 2 a 140 caracteres, rubro elegido y celular chileno de 9 dígitos que empieza en 9 (espacios permitidos). Sin tienda llama a `POST /stores`; con tienda, a `PATCH …/onboarding/1`.
4. **Paso 2 · Colores** (decisión 3): 6 paletas predefinidas (primario + secundario) como grupo de radios accesible, con una vista previa (encabezado y botón de ejemplo con el nombre de la tienda) y "Omitir por ahora" (completa el paso sin colores). El color primario de cada paleta tiene contraste ≥ 4,5:1 con el blanco (prueba unitaria). El logo queda para 2A-1 (aviso "Podrás subir tu logo más adelante").
5. **Paso 3 · Primer producto** (decisión 4): nombre, precio en CLP (entero, sin decimales, formato chileno en la vista) y stock (entero ≥ 0), con "Mostrar en mi vitrina" **marcada por defecto**. "Continuar" crea el producto (`POST /products`) y completa el paso. Si la tienda ya tiene productos (volvió atrás o retomó), muestra "Ya agregaste N producto(s)" y permite continuar sin crear otro.
6. **Paso 4 · Formas de pago**: casillas "Efectivo", "Transferencia" y "A coordinar por WhatsApp"; al menos una para continuar. Al completarlo, el onboarding queda `completo`.
7. **Redirecciones** (decisión 2): sin tienda, las pantallas privadas de `admin_tienda` llevan a `/onboarding` (consulta `GET /stores/me` en la guardia, cacheada con TanStack Query). Con la tienda creada y el onboarding a medias se puede usar la app; el dashboard muestra la tarjeta "Termina de configurar tu tienda (paso N de 4)" con "Continuar configuración". Con el onboarding completo, `/onboarding` redirige al dashboard.
8. **Al terminar** (decisión 6): dashboard con la tarjeta "¡Tu tienda está lista!", el enlace de la vitrina (`<origen>/t/<slug>`, D-09), "Copiar enlace" (Clipboard API, con confirmación anunciada por `aria-live`) y "Compartir por WhatsApp" (`https://wa.me/?text=…`). Sin "Ver mi vitrina" hasta 3B-1. Si la tienda no está activada (ningún producto publicado), la tarjeta lo dice: "Publica al menos un producto para que tus clientes lo vean" (D-22).
9. **Analítica** (decisión 5): módulo `src/app/analytics.ts` con `track(event, params)` y los eventos `onboarding_step` (`{ step }`) y `onboarding_complete`. En esta iteración **no envía nada** (no hay banner de consentimiento): 5B-1 conecta GA4 detrás del consentimiento. Pruebas unitarias de que se llama en cada paso.
10. **4 estados** en la pantalla: cargando (esqueleto), error al cargar la tienda (con "Reintentar"), formulario y éxito.

## Accesibilidad y diseño
- WCAG 2.1 AA: un solo `h1` por paso con foco al cambiar de paso; etiquetas visibles; objetivos táctiles ≥ 44 px; navegación completa con teclado; axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal.
- Solo tokens del sistema de diseño (check-tokens); los colores de las paletas viven como datos en un archivo de la feature (son datos de la tienda, no estilos de la app).

## Seguridad y privacidad
- Sin datos nuevos en el navegador: el estado vive en la API; nada en `localStorage`.
- El teléfono solo viaja a la API de la propia usuaria. `track()` no recibe datos personales (solo el número de paso).

## Criterios de aceptación
1. Una cuenta nueva llega a `/onboarding` en el paso 1 ("Paso 1 de 4"); las pantallas privadas sin tienda redirigen ahí.
2. Salir en el paso 2 ("Guardar y continuar después" o recargar) y volver a entrar retoma el paso 2 con los datos guardados; "Atrás" muestra el paso 1 con lo guardado.
3. Errores del cliente y de la API (422 por campo, 409, red) se muestran asociados a su campo o en un aviso, con foco al primero.
4. El paso 2 se puede omitir; elegir una paleta la guarda y la vista previa la muestra.
5. El paso 3 crea el producto con "Mostrar en mi vitrina" marcada; retomado con productos, permite continuar sin crear otro.
6. Al completar el paso 4, el dashboard muestra "¡Tu tienda está lista!" con el enlace `/t/<slug>`, copiar y compartir por WhatsApp; la tienda queda activada solo con ≥ 1 producto publicado (D-22).
7. Con el onboarding a medias, el dashboard muestra "Termina de configurar tu tienda (paso N de 4)"; con el onboarding completo, `/onboarding` lleva al dashboard.
8. `track('onboarding_step')` y `track('onboarding_complete')` se llaman en cada paso y al terminar, sin enviar nada a terceros.
9. **Calidad:** lint + check-tokens, typecheck, pruebas unitarias, build y E2E (flujo completo contra la API real, axe a 3 anchos, consola limpia) en verde; capturas en `docs/capturas/1B-2/`; en vivo sin errores ni warnings; CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):** validación del paso 1 (teléfono, nombre, rubro), contraste de las paletas, máquina de pasos (paso visible, "Atrás"), mapeo de errores 422/409, guardia de redirección, tarjetas del dashboard, `track()`.
- **E2E (Playwright + axe):** registro → pasos 1–4 → dashboard con el enlace; retomar en el paso 2 tras recargar; omitir el paso 2; errores de validación; redirección sin tienda; capturas a 1920 / 1440 / 390 px.
- **En vivo:** flujo completo en `http://localhost:5173` contra la API de desarrollo, consola limpia.

## Fuera de alcance
- Logo con Cloudinary (2A-1), vitrina pública `/t/:slug` (3B-1), banner de cookies y envío a GA4 (5B-1), edición del slug y de los datos de la tienda (4D-1), dashboard real con KPI (2C-1).

## Riesgos
- **Guardia con una consulta extra:** cada navegación privada necesita saber si hay tienda. Mitigación: la consulta se cachea con TanStack Query y se invalida al crear la tienda y al cerrar sesión.
- **Clipboard API** no disponible (contexto no seguro o permiso denegado): se muestra el enlace seleccionable y el aviso "Copia el enlace manualmente".

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. Una sola ruta `/onboarding`; el paso lo decide el servidor y "Atrás" vuelve sin perder datos.
2. Sin tienda → `/onboarding`; con la tienda a medias se usa la app y el dashboard muestra "Termina de configurar tu tienda (paso N de 4)".
3. Paso 2 con 6 paletas predefinidas con buen contraste, vista previa y "Omitir por ahora".
4. Paso 3 con nombre, precio, stock y "Mostrar en mi vitrina" marcada por defecto.
5. `analytics.track()` llamado en cada paso, sin envío hasta el banner de cookies y GA4 (5B-1).
6. Al terminar, dashboard con "¡Tu tienda está lista!", el enlace de la vitrina, "Copiar enlace" y "Compartir por WhatsApp"; sin "Ver mi vitrina" hasta 3B-1.

## Resultado
Implementada el 2026-12-17 en `pedro/1b-2-onboarding-frontend` (issue #18); revisión manual de Pedro OK; PR #19, aprobado y mergeado el 2026-12-17. Cumplimiento de los criterios:

| # | Cómo se verifica |
|---|---|
| 1 | E2E (`e2e/onboarding.spec.ts`): una cuenta nueva que entra a `/pedidos` termina en `/onboarding`, "Paso 1 de 4" (`progressbar` con `aria-valuenow`). E2E de 1A-1: el registro lleva al paso 1, también al recargar. Unitarias de la guardia (`guards.test.ts`). |
| 2 | E2E: "Guardar y continuar después" en el paso 2 → dashboard → recarga → "Continuar configuración" vuelve al paso 2 con la paleta guardada; "Atrás" muestra el paso 1 con nombre, rubro y WhatsApp guardados; al recargar sigue en el paso 2. Unitarias: tras volver atrás, "Continuar" no salta el paso pendiente. |
| 3 | E2E y unitarias: errores del cliente (nombre, rubro, celular que no empieza en 9, precio con decimales) asociados a su campo (`toHaveAccessibleDescription`), foco en el primero; 422 de la API en su campo y 409 / red en un aviso con `role="alert"` que recibe el foco. |
| 4 | E2E: "Omitir por ahora" avanza al paso 3 sin enviar colores; elegir una paleta actualiza la vista previa y se guarda. Unitarias: las 6 paletas tienen contraste ≥ 4,5:1 con el blanco. |
| 5 | E2E: el producto se crea con "Mostrar en mi vitrina" marcada. Unitarias: con productos ya cargados se continúa sin crear otro; si el guardado del paso falla después de crear el producto, reintentar no lo duplica. |
| 6 | E2E: al terminar, el dashboard muestra "¡Tu tienda está lista!" con `<origen>/t/<slug>`; "Copiar enlace" deja el enlace en el portapapeles y anuncia "Enlace copiado."; "Compartir por WhatsApp" abre `wa.me` en otra pestaña (`noopener`); sin "Ver mi vitrina". Unitarias: sin productos publicados, la tarjeta pide publicar uno (D-22). |
| 7 | E2E: con la tienda a medias, la tarjeta "Termina de configurar tu tienda (paso 2 de 4)"; con el onboarding completo, `/onboarding` lleva al dashboard. |
| 8 | Unitarias: `onboarding_step` en cada paso completado, `onboarding_complete` al terminar y nada con "Guardar y continuar después"; sin destino registrado, `track()` no envía nada. |
| 9 | Frontend: lint + check-tokens y typecheck limpios, 221 pruebas unitarias, build (bundle inicial 63,3 KB gz; el onboarding se carga aparte, 8 KB gz) y `npm audit --omit=dev --audit-level=high` sin hallazgos; E2E 59/59 con axe a 1920 / 1440 / 390 px y consola limpia. Capturas en `docs/capturas/1B-2/`. En vivo (5173 → API en 3000, 390 px): registro → pasos 1–4 → "¡Tu tienda está lista!". La CI se verifica en el PR. |

**Ajustes durante la implementación**
- **404 esperado en la consola:** sin tienda, `GET /stores/me` responde 404 (decisión 1 de 1B-1) y Chrome lo anota como "Failed to load resource". Como el 401 del refresh sin sesión (0C-2), es el comportamiento correcto: las E2E lo declaran (`NO_STORE`), y en vivo es el único mensaje de la consola, una vez, antes de crear la tienda.
- **Feature `store` aparte:** los contratos de la API, la consulta de la tienda (TanStack Query) y los enlaces viven en `src/features/store/`, porque los usan el onboarding, el dashboard y la guardia del router. El `queryClient` de la app se exporta desde `app/query.ts` para la guardia.
- **Mi cuenta sin tienda:** `/cuenta` no exige tener la tienda creada, y el onboarding tiene "Cerrar sesión" (el layout de enfoque no tiene navegación).
- **Sistema de diseño:** nuevo `SelectField` (rubro), agregado al catálogo; `AppButton` acepta `href` para enlaces externos (otra pestaña, `noopener noreferrer`, aviso para lectores de pantalla); el cliente HTTP suma `patch`.
- **Paletas y `check-tokens`:** los colores de las paletas son datos de la tienda, así que `check-tokens` exceptúa por nombre solo `features/onboarding/data/palettes.ts`. Las pruebas toman los colores de ese archivo, sin literales.
- **Cuentas E2E con tienda:** `backend/scripts/e2e-users.ts` deja a cada cuenta con una tienda a medias (paso 2) para que las pruebas de 0C-2 y 0D-1 sigan entrando a la app. La prueba de teclado de 0D-1 ahora llega primero a "Continuar configuración".
- **Nombre accesible de las casillas:** en vivo se vio que el nombre incluía la ayuda; ahora el nombre es solo el título (`aria-labelledby`) y la ayuda queda como descripción. Las E2E lo exigen con nombres exactos.
- **Vitest intermitente:** el error "reading 'config'" / "failed to find the current suite" apareció dos veces en la primera corrida tras crear archivos y no se pudo reproducir; la segunda corrida pasó completa. Queda en observación.
