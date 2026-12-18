# Sprint 01 · Iteración 1A-1 — Landing y registro
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · 🟢 PR #15 mergeado el 2026-12-17 · **Issue:** #14 · **Rama:** `pedro/1a-1-landing-registro`, creada desde `main` después del merge de 0E-1 (PR #13)
**Referencias:** mockup P1 (`docs/mockups/digitalizatupyme_landing_page.html`) · RB-08 · D-23 · D-26 · `LINEAR_ESTRUCTURA` [1A-1] · spec 0C-1 (`POST /auth/register`) · spec 0C-2 (sesión, login) · spec 0D-1 (`PublicLayout`) · STACK §6, §10 · `.cursorrules` §2, §4 · perfil WEB
---

## Objetivo
Que una persona que llega a DigitalizaTuPyme **entienda en segundos qué ofrece y cree su cuenta gratis** desde el celular, dando su consentimiento de forma explícita (RB-08), y quede con la sesión iniciada en `/onboarding`.

## Historias de usuario (por rol)
- **Como emprendedor/a que llega por primera vez**, quiero ver qué es y cuánto cuesta empezar, para decidir si me sirve.
- **Como emprendedor/a**, quiero crear mi cuenta con pocos datos y desde el celular, y seguir directo a configurar mi tienda.
- **Como emprendedor/a**, quiero saber qué acepto antes de registrarme (Términos y Privacidad).
- **Como persona que ya tiene cuenta**, quiero llegar al login desde la landing.

## Lo que muestra el mockup (P1)
- **Header:** logo y "Iniciar sesión" (en el mockup apunta a `#registro`; aquí va a `/login`, como en 0D-1).
- **Hero:** "Tu tienda en línea en 30 minutos", "Sin conocimientos técnicos. Sin complicaciones.", botones **"Crear mi tienda gratis"** (→ `#registro`) y **"Ver cómo funciona"** (→ `#beneficios`), ilustración con la etiqueta "Gratis para empezar".
- **Beneficios** ("Pensado para tu negocio"): 3 tarjetas, Fácil de usar, Precios accesibles y Soporte en español.
- **Testimonio:** 5 estrellas, cita de "María C., Emprendedora de panadería artesanal".
- **Registro** ("Crea tu tienda gratis hoy"): correo, contraseña, "Registrarme gratis" y "¿Ya tienes cuenta? Inicia sesión".
- **Footer:** Términos, Privacidad, Contacto; Instagram, Facebook y "Soporte por WhatsApp"; "Hecho con ❤️ en Chile".
- **Diferencias que corrige esta iteración:** el mockup no tiene la casilla de consentimiento (D-23 la exige) ni el campo de nombre que pide la API (decisión 1); su mensaje "Revisa tu correo para activar tu tienda" no aplica, porque el MVP no verifica correo (D-23): tras registrarse se entra a `/onboarding`.

## Alcance
**Frontend** (sin cambios en el backend; usa `POST /api/v1/auth/register` de 0C-1, que ya exige `acceptPrivacy: true`, valida la política de contraseña y devuelve la sesión)
1. **Landing** en `src/features/landing/` (reemplaza el placeholder `LandingView`), dentro de `PublicLayout`: hero, beneficios, testimonio (decisión 2), registro y footer. Íconos de `@lucide/vue` en lugar de Material Symbols. Solo tokens (`check-tokens`).
2. **Formulario de registro** (`RegisterForm.vue`):
   - campos según la decisión 1: **nombre**, **correo** (`autocomplete="email"`) y **contraseña** (`autocomplete="new-password"`, "Mostrar contraseña" como en el login, pista "Al menos 8 caracteres");
   - casilla **"Acepto los Términos y la Política de privacidad"**, sin marcar, con enlaces que abren `/terminos` y `/privacidad` en otra pestaña (para no perder lo escrito);
   - **"Registrarme gratis" deshabilitado** mientras la casilla no esté marcada; validación en el cliente al enviar (campos vacíos, formato de correo, largo de contraseña) y mensajes del servidor por campo (400 con `errors`, 409 "Ya existe una cuenta con ese correo…", 429 límite de intentos, error de red);
   - errores asociados con `aria-describedby` (`InputField`), foco al primer campo con error, botón con estado "Creando tu cuenta…";
   - al registrarse: la sesión se guarda en el store (igual que el login) y se navega a `/onboarding`.
3. **Sesión:** `sessionStore.register()` y `authApi.register()`; con sesión iniciada, la landing mantiene "Ir a mi tienda" (0D-1) y el formulario se reemplaza por ese acceso.
4. **Páginas legales** `/terminos` y `/privacidad` (públicas, `PublicLayout`, `meta.title`): título, aviso visible **"Texto en preparación"** y un contenido vacío listo para pegar el texto aprobado (`src/features/legal/`). Se agrega al plan que **5B-1 no despliega sin los textos reales** (decisión de Pedro del 2026-12-17).
5. **Footer** según la decisión 3, con "Hecho con ❤️ en Chile" (el emoji con `aria-hidden` y texto accesible "amor").
6. **Ilustración del hero** según la decisión 4.
7. **Tokens D-26:** se agregan solo si la landing los usa (no los usa según el mockup); si no, quedan para 2B-1.
8. **Lighthouse** según la decisión 5.

## Accesibilidad y UX (`.cursorrules` §2, §4)
- WCAG 2.1 AA con axe en landing, `/terminos` y `/privacidad` a 1920, 1440 y 390 px; un `h1` por página; secciones con encabezados en orden.
- Formulario: etiquetas visibles, `required`, errores en texto (no solo color) y anunciados; casilla con área táctil ≥ 44 px; el botón deshabilitado explica por qué ("Acepta los Términos y la Política de privacidad para continuar", asociado con `aria-describedby`).
- "Crear mi tienda gratis" lleva al formulario y **mueve el foco al primer campo**; "Ver cómo funciona" lleva a beneficios.
- Sin scroll horizontal en 390 px; objetivos táctiles ≥ 44 px; respeta `prefers-reduced-motion` en el desplazamiento suave.

## Seguridad y privacidad
- El consentimiento lo exige el servidor (0C-1); la casilla del cliente es solo UX. Se guarda la fecha de aceptación (ya implementado).
- La contraseña nunca se guarda en el navegador ni se registra en logs; el access token queda en memoria y el refresh en la cookie `HttpOnly` (0C-2).
- El 409 de correo existente es el comportamiento de 0C-1 (riesgo de enumeración aceptado en esa spec, mitigado con rate limiting de 5 registros por hora por IP).
- Enlaces externos del footer con `rel="noopener noreferrer"`.

## Riesgos
- **Lighthouse en rendimiento > 90 en móvil:** el mayor riesgo es la ilustración (980 KB en el mockup) y las fuentes. Mitigación: decisión 4 y fuentes ya autoalojadas (0A-1); el resto de la app se carga con rutas perezosas.
- **Textos legales:** mientras no existan, un registro real aceptaría textos vacíos; por eso el bloqueo de despliegue en 5B-1.

## Decisiones para aprobar
1. **Nombre en el registro** (la API de 0C-1 lo exige; el mockup no lo pide):
   - **a)** **Agregar el campo "Tu nombre"** antes del correo. *(Recomendada: el dashboard saluda por nombre y no hay que tocar la API ni el modelo.)*
   - **b)** Quitar el nombre del registro (cambiar la API) y pedirlo en el onboarding.
2. **Testimonio de "María C."** (es ficticio; mostrarlo como real sería engañoso):
   - **a)** **Mostrarlo como en el mockup con la etiqueta visible "Testimonio de ejemplo"**, y reemplazarlo por uno real del piloto (fase 3 del Gantt). *(Recomendada: respeta el diseño y es honesto.)*
   - **b)** Ocultar la sección hasta tener testimonios reales.
3. **Contacto, Instagram, Facebook y WhatsApp del footer** (aún no hay cuentas ni número):
   - **a)** **Cada enlace se configura con una variable de entorno** (`VITE_CONTACT_EMAIL`, `VITE_SUPPORT_WHATSAPP`, `VITE_INSTAGRAM_URL`, `VITE_FACEBOOK_URL`) y **solo se muestra si tiene valor**; tú entregas los datos antes de desplegar. *(Recomendada: sin enlaces rotos ni datos inventados.)*
   - **b)** Dejarlos apuntando a `#` como en el mockup.
4. **Ilustración del hero** (PNG de 980 KB; dice "TIENDA ER LÍNEA" en el celular dibujado):
   - **a)** **Usar la ilustración del mockup convertida a WebP en 2 tamaños (≈ 600 y 1200 px de ancho, < 100 KB cada uno)** con `srcset`, `width`/`height` y `fetchpriority="high"`; la conversión se hace una vez con ffmpeg local y solo se versiona el resultado. *(Recomendada: fiel al mockup; el error de texto es pequeño y se puede reemplazar la imagen más adelante.)*
   - **b)** Sin ilustración: un bloque con íconos y la etiqueta "Gratis para empezar".
5. **Cómo medir Lighthouse** (la meta lo exige y hoy no hay herramienta):
   - **a)** **Agregar `lighthouse` (paquete oficial de Google) como dependencia de desarrollo del frontend** con un script `npm run lighthouse` que mide el build de producción (`vite preview`) en modo móvil y guarda el informe en `docs/capturas/1A-1/`; se corre localmente, no en la CI. *(Recomendada: reproducible y sin depender de la CI.)*
   - **b)** Medir a mano con Lighthouse de Chrome DevTools y anotar los puntajes en la spec.
   - **c)** Lighthouse CI en GitHub Actions. Más automático, pero agrega configuración y resultados variables en los runners.

## Criterios de aceptación
1. La landing en 390, 1440 y 1920 px muestra hero, beneficios, testimonio (decisión 2), registro y footer (decisión 3) según el mockup, sin scroll horizontal y con axe sin violaciones.
2. "Registrarme gratis" queda deshabilitado sin la casilla marcada; el servidor rechaza igual un registro sin consentimiento (prueba de 0C-1, se verifica que sigue).
3. Con datos válidos se crea la cuenta, la sesión queda iniciada y se llega a `/onboarding`; al recargar sigue la sesión.
4. Errores legibles en español y asociados al campo (`aria-describedby`): campos vacíos, correo inválido, contraseña corta o común (del servidor), correo ya registrado (409) y límite de intentos (429).
5. "¿Ya tienes cuenta? Inicia sesión" y "Iniciar sesión" del header llevan a `/login`; con sesión, la landing ofrece "Ir a mi tienda".
6. `/terminos` y `/privacidad` existen, muestran "Texto en preparación" y se abren desde el formulario y el footer.
7. Lighthouse móvil de la landing: rendimiento > 90 y accesibilidad > 95 (decisión 5).
8. **Calidad:** lint + check-tokens, typecheck, pruebas unitarias, build y `npm audit` limpios; E2E en verde; CI en verde; consola sin errores ni warnings en vivo.

## Plan de pruebas
- **Unitarias (Vitest):** `RegisterForm` (botón deshabilitado sin casilla, validación del cliente, errores del servidor por campo, 409, 429, foco al primer error, estado de envío); `sessionStore.register`; footer según variables (decisión 3).
- **E2E (Playwright):** registro completo → `/onboarding` → recarga mantiene sesión; errores (correo existente con la cuenta demo de 0E-1, contraseña común); "Crear mi tienda gratis" enfoca el formulario; enlaces legales; axe y capturas a 1920 / 1440 / 390 px en `docs/capturas/1A-1/`; regresión de 0C-2 y 0D-1.
- **Lighthouse:** según la decisión 5, sobre el build de producción.

## Fuera de alcance
- Onboarding (1B-1, 1B-2), verificación de correo (D-23) y recuperación de contraseña.
- Textos legales definitivos (los entrega Pedro).
- Analítica (GA4 con consentimiento, 5B-1) y SEO avanzado (se deja `title` y `meta description`).

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a**.
1. El registro pide "Tu nombre", correo y contraseña; la API de 0C-1 no cambia.
2. El testimonio se muestra con la etiqueta visible "Testimonio de ejemplo" hasta tener uno real del piloto.
3. Contacto, WhatsApp, Instagram y Facebook se configuran con `VITE_CONTACT_EMAIL`, `VITE_SUPPORT_WHATSAPP`, `VITE_INSTAGRAM_URL` y `VITE_FACEBOOK_URL`; sin valor, el enlace no se muestra.
4. Ilustración del mockup convertida una vez a WebP en 2 tamaños (< 100 KB cada uno), con `srcset`.
5. `lighthouse` como dependencia de desarrollo del frontend y `npm run lighthouse` local sobre el build de producción en modo móvil.

## Resultado
Implementada el 2026-12-17 en `pedro/1a-1-landing-registro` (issue #14); revisión manual de Pedro OK; PR #15, aprobado y mergeado el 2026-12-17. Los 8 criterios se cumplen:

| # | Cómo se verifica |
|---|---|
| 1 | E2E a 1920 / 1440 / 390 px: hero, beneficios, testimonio con "Testimonio de ejemplo", registro y footer; axe sin violaciones y sin scroll horizontal, también con los errores del formulario visibles. Capturas en `docs/capturas/1A-1/`. Unitarias de `LandingPage` (un solo `h1`, secciones, imagen WebP con `srcset`). |
| 2 | E2E y unitarias: "Registrarme gratis" deshabilitado sin la casilla, con la pista asociada (`aria-describedby`). El servidor sigue exigiendo `acceptPrivacy` (prueba de integración de 0C-1, sin cambios). |
| 3 | E2E contra la API real: registro con un correo nuevo → `/onboarding` con sesión → al recargar sigue en `/onboarding`. En vivo (5173 → API en 3000): registro de `prueba-1a1@pyme.example` y recarga, consola sin errores ni warnings. |
| 4 | E2E: errores del cliente asociados a cada campo (`toHaveAccessibleDescription`), correo ya registrado (409, cuenta demo) y contraseña común (422 de la política de 0C-1). Unitarias: 429, error de red, error inesperado, foco al primer error y doble envío. |
| 5 | E2E: "Iniciar sesión" del header (desde `sm`) y "¿Ya tienes cuenta? Inicia sesión" llevan a `/login`; regresión de 0D-1 a 390 px. Unitarias: con sesión, el registro se reemplaza por "Ir a mi tienda". |
| 6 | E2E: `/terminos` desde el footer y `/privacidad` desde el registro en otra pestaña, sin perder lo escrito; ambas con "Texto en preparación". |
| 7 | `npm run lighthouse` (móvil, build de producción): **rendimiento 100, accesibilidad 96**, buenas prácticas 100 y SEO 100; FCP 0,8 s, LCP 1,4 s, TBT 30 ms, CLS 0. Informe en `docs/capturas/1A-1/lighthouse-landing-movil.html`. |
| 8 | Frontend: lint + check-tokens y typecheck limpios, 152 pruebas unitarias y build (bundle inicial 58,6 KB gz); E2E 53/53; `npm audit --omit=dev --audit-level=high` sin hallazgos. |

**Ajustes durante la implementación**
- **Footer en el layout:** el footer del mockup quedó en `PublicLayout`, así lo comparten la landing, las páginas legales y la 404. `PublicLayout` recibe `fullWidth` (por `meta.fullWidth`) para que la landing arme sus secciones a todo el ancho.
- **Anclas y desplazamiento:** el router ahora vuelve arriba al cambiar de página (antes, al ir a una página pública desde el footer se quedaba abajo) y baja a un ancla (`/#registro`). Con un ancla, el foco va a su destino (al primer campo, si es un formulario) en vez del `h1`. El login enlaza "Crea tu tienda gratis" a `/#registro`.
- **Instagram y Facebook:** Lucide ya no incluye íconos de marcas; se usan los SVG del mockup.
- **Contraste del logotipo en Lighthouse:** Lighthouse marca el verde de "TuPyme" en el logotipo. WCAG 1.4.3 exime el texto de los logotipos (las E2E con axe ya lo excluyen desde 0D-1) y no se cambió la marca; aun así la accesibilidad da 96.
- **`robots.txt`:** se agregó, porque la app respondía el HTML en esa ruta (SEO de Lighthouse). Pide no indexar las pantallas privadas ni el login.
- **Títulos:** la landing se titula "Tu tienda en línea en 30 minutos · DigitalizaTuPyme", como el mockup.
- **Tokens D-26:** la landing no los usa; quedan para 2B-1.
- **Cuentas de prueba:** las E2E de registro usan un correo nuevo por corrida (`e2e-registro-…@pyme.example`), porque la BD de pruebas conserva las cuentas.
