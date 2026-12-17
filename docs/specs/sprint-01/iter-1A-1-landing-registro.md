# Sprint 01 · Iteración 1A-1 — Landing y registro
**Estado:** 📝 Spec en borrador · **Issue:** #14 · **Rama:** `pedro/1a-1-landing-registro`, creada desde `main` después del merge de 0E-1 (PR #13)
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

## Decisiones tomadas al aprobar
_(se completa al aprobar)_

## Resultado
_(se completa al cerrar la iteración)_
