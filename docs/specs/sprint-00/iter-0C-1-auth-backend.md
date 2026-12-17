# Sprint 00 · Iteración 0C-1 — Autenticación backend
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · **Issue:** #6 · **Rama:** `pedro/0c-1-auth-backend`, creada desde `main` después del merge de 0B-1 (PR #5)
**Referencias:** STACK §3.2, §7 · `.cursorrules` §6, §7, §8 · RB-08 · D-10, D-23, D-24 · `docs/THREAT_MODEL.md` (suplantación, fuerza bruta, robo de sesión) · perfil API
---

## Objetivo
Que un emprendedor pueda **crear su cuenta** (con consentimiento de privacidad, RB-08), **iniciar y cerrar sesión** y **mantenerla** de forma segura, y dejar listo el middleware de autenticación y roles que usarán todas las iteraciones siguientes. Solo backend: la pantalla de login llega en 0C-2 y el formulario de registro en 1A-1.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero registrarme con mi correo y una contraseña aceptando la política de privacidad, para empezar a configurar mi tienda.
- **Como emprendedor/a**, quiero que mi sesión se mantenga mientras uso la app (incluso al recargar) y poder cerrarla, para no tener que entrar a cada rato ni dejarla abierta en un equipo ajeno.
- **Como emprendedor/a**, quiero que nadie pueda adivinar mi contraseña probando muchas veces ni reutilizar una sesión robada.
- **Como soporte (`admin_plataforma`, D-10)**, quiero iniciar sesión con mi rol, para atender tickets en el Sprint 4 (la cuenta se crea por seed o script, no por registro público).

## Alcance
**Backend**
1. **Endpoints** en `/api/v1/auth` (módulo `src/modules/auth/`: rutas → servicio → repositorio, DTO con zod, documentados en OpenAPI). Ver tabla API.
2. **Registro:** nombre, correo, contraseña y `acceptPrivacy: true` obligatorio (D-23). Guarda `consentimiento_privacidad = true` y `consentimiento_fecha = now()`. El correo se normaliza (`trim` + minúsculas). Rol siempre `admin_tienda` (el registro público nunca crea `admin_plataforma`). Comportamiento al terminar: decisión 1. Correo ya registrado: decisión 2.
3. **Contraseñas:** bcrypt con `BCRYPT_ROUNDS` (≥ 12; solo en `test` se permite menos para que las pruebas sean rápidas). Política: decisión 5. En el login con un correo inexistente igual se ejecuta una comparación bcrypt contra un hash fijo, para que el tiempo de respuesta no revele si el correo existe.
4. **Access token:** JWT HS256 (`jsonwebtoken` 9) firmado con `JWT_SECRET`, vida `JWT_ACCESS_EXPIRATION` (15 min). Claims: `sub` (id de usuario), `role`, `iss`, `aud`, `iat`, `exp`. Se verifica fijando el algoritmo, el emisor y la audiencia. Va en el cuerpo de la respuesta; el frontend lo guarda solo en memoria (STACK §7).
5. **Refresh token:** valor aleatorio opaco de 32 bytes (no JWT). En la BD se guarda solo su **HMAC-SHA256 con `JWT_REFRESH_SECRET`** (`sesiones.token_hash`), con `familia_id`, expiración (`JWT_REFRESH_EXPIRATION`, 7 días), IP y user agent truncado. Cookie `dtp_refresh`: `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth; Max-Age` = vida del refresh.
6. **Rotación y reutilización:** cada `POST /auth/refresh` revoca el token usado y emite uno nuevo de la misma familia. Si llega un refresh **ya revocado**, se revocan **todas las sesiones del usuario** (STACK §7), se registra en auditoría y se responde 401. Refresh vencido, inexistente o de un usuario inactivo → 401 y se borra la cookie.
7. **Logout:** revoca la sesión de la cookie (si existe) y borra la cookie. Siempre 204, también sin cookie (idempotente).
8. **Sesiones simultáneas:** decisión 4.
9. **Middleware** reutilizable en `src/shared/auth/`: `requireAuth` (Bearer válido y usuario activo → `req.auth = { userId, role }`; si no, 401 con `WWW-Authenticate: Bearer`) y `requireRole(...roles)` (403). Las rutas nuevas quedan **autenticadas por defecto** (`.cursorrules` §7).
10. **Fuerza bruta:** rate limit por IP en registro (5 por hora), login (10 cada 15 min) y refresh (30 cada 15 min), además del límite base. Bloqueo progresivo por cuenta en el login: decisión 3. Todos responden 429 problem+json con `Retry-After`.
11. **CSRF en los endpoints con cookie** (`refresh` y `logout`): decisión 6.
12. **Auditoría** (tabla `auditoria`, con `correlation_id`): `auth.registro`, `auth.login_fallido`, `auth.bloqueo`, `auth.logout` y `auth.reuso_refresh`. Nunca guarda contraseñas, tokens ni hashes.
13. **Configuración:** se agregan a `env.ts` `JWT_ACCESS_EXPIRATION`, `JWT_REFRESH_EXPIRATION`, `BCRYPT_ROUNDS` y `APP_ORIGIN` (origen permitido del frontend para la decisión 6; en local `http://localhost:5173`).
14. **Mensajes** en español y genéricos: "Correo o contraseña incorrectos.", "Tu sesión expiró. Vuelve a iniciar sesión.", "Hiciste demasiados intentos. Intenta nuevamente en N minutos."

**Frontend:** no aplica (0C-2). **Datos demo:** el usuario demo y el de soporte se crean en el seed de 0E-1.

## Modelo de datos
- Usa `usuarios` (incluido `consentimiento_fecha`), `sesiones` y `auditoria`, creadas en 0B-1.
- Si se aprueba la decisión 3.a, una migración nueva agrega a `usuarios`: `intentos_fallidos int not null default 0 CHECK (>= 0)` y `bloqueado_hasta timestamptz null`.
- **Agregado al implementar:** `sesiones.motivo_revocacion` (`rotacion`, `logout`, `limite`, `reuso`, con `CHECK` y coherencia con `revocada_en`). Sin este dato, una sesión cerrada por el límite de 5 o por logout se confundiría con un token robado y, al intentar renovarla, cerraría todas las sesiones del usuario.
- No se borran sesiones: las revocadas y vencidas quedan como historial (la limpieza periódica es un job de 5B-1).

## API
| Método | Ruta | Acceso | Respuesta |
|---|---|---|---|
| POST | `/api/v1/auth/register` | público | 201 `{ accessToken, expiresIn, user }` + cookie (según decisión 1) · 409 · 422 · 429 |
| POST | `/api/v1/auth/login` | público | 200 `{ accessToken, expiresIn, user }` + cookie · 401 genérico · 422 · 429 |
| POST | `/api/v1/auth/refresh` | cookie | 200 `{ accessToken, expiresIn, user }` + cookie nueva · 401 |
| POST | `/api/v1/auth/logout` | cookie (opcional) | 204 + cookie borrada |
| GET | `/api/v1/auth/me` | Bearer | 200 `{ user }` · 401 |

`user` = `{ id, name, email, role }`. Nunca incluye `password_hash`, intentos fallidos ni datos de sesión.

## Seguridad y privacidad
- Contraseñas solo como hash bcrypt; tokens de refresh solo como HMAC; el access token nunca se guarda en el servidor.
- Logs y auditoría sin contraseñas, tokens, cookies ni hashes (redacción de 0B-1 + pruebas).
- Mensajes que no revelan si un correo existe en el login; tiempo de respuesta similar con y sin cuenta.
- Endpoints públicos justificados: `register` y `login` (STACK §7), `refresh` y `logout` (dependen de la cookie, no del Bearer).
- RB-08: sin `acceptPrivacy: true` no se crea la cuenta (422), y la BD lo exige también con el `CHECK` de 0B-1.

## Riesgos
- **bcrypt es un módulo nativo:** si falla la instalación en Windows o en la CI, se detiene y se informa (no se cambia de librería sin aprobación).
- **Cookie `Secure` en local:** los navegadores la aceptan en `http://localhost`; se verifica en vivo.
- **Fuerza bruta distribuida** (muchas IP contra una cuenta): la cubre el bloqueo por cuenta (decisión 3), no el límite por IP.
- **Bloqueo como denegación de servicio** (alguien bloquea la cuenta de otro a propósito): bloqueo corto y progresivo, nunca permanente.

## Criterios de aceptación
1. Un registro válido crea el usuario con rol `admin_tienda`, el hash bcrypt (nunca la contraseña) y `consentimiento_fecha`. Sin `acceptPrivacy: true`, o con una contraseña fuera de política, responde 422 con `errors[]` y no crea nada.
2. El login correcto devuelve un access token verificable (claims y vida de 15 min) y la cookie con los atributos exactos; un login incorrecto responde 401 con el mismo mensaje y en un tiempo similar con y sin cuenta.
3. `refresh` rota el token: el nuevo funciona y el anterior ya no. Usar un token rotado revoca todas las sesiones del usuario y deja el registro `auth.reuso_refresh`.
4. `logout` revoca la sesión y borra la cookie; el refresh posterior responde 401. Sin cookie también responde 204.
5. `GET /auth/me` responde 200 con un token válido y 401 (con `WWW-Authenticate`) sin token, con un token vencido, con una firma o algoritmo inválido (incluido `alg: none`) o con un usuario inactivo. `requireRole` responde 403 con un rol que no corresponde.
6. Los límites de frecuencia y el bloqueo progresivo responden 429 con `Retry-After`; el bloqueo se libera al vencer y un login correcto reinicia el contador.
7. Los endpoints con cookie aplican la protección de la decisión 6 (pruebas con y sin el encabezado esperado).
8. Ninguna respuesta, log ni registro de auditoría contiene contraseñas, tokens, cookies ni hashes (pruebas sobre la salida).
9. La configuración rechaza `BCRYPT_ROUNDS` < 12 fuera de `test` y expiraciones con formato inválido.
10. **Calidad:** `lint`, `typecheck`, `test` y `build` limpios; CI en verde; verificación en vivo con Playwright `request` contra la BD local (registro → me → refresh → reuso → logout → bloqueo), con el log sin errores ni warnings inesperados.

## Plan de pruebas
- **Unitarias:** política de contraseña, firma y verificación del JWT (vencido, `alg: none`, otra audiencia), HMAC del refresh, cálculo del bloqueo progresivo con reloj simulado, configuración nueva.
- **Integración (Supertest + PostgreSQL real):** los 5 endpoints con casos felices y negativos, rotación, reutilización, sesiones simultáneas, límites 429, CSRF, auditoría y ausencia de secretos en respuestas y logs.
- **En vivo:** servidor local + Playwright `request` recorriendo el flujo completo y revisando cookies, cabeceras y log.

## Fuera de alcance
- Pantalla de login, store de sesión y guardias del frontend (0C-2); formulario de registro con enlaces legales (1A-1).
- Verificación de correo (D-23) y recuperación de contraseña: quedan para después del MVP (requieren envío de correo real).
- Cambio de contraseña y "cerrar todas mis sesiones" desde la app (Mi cuenta, Sprint 4).
- Creación de la tienda al registrarse (1B-1).

## Decisiones para aprobar
1. **¿El registro deja la sesión iniciada?**
   - **a)** **Sí:** responde 201 con access token y cookie, igual que el login, y el frontend pasa directo al onboarding. *(Recomendada: un paso menos en el embudo de activación, RB-05.)*
   - **b)** No: responde 201 solo con el usuario y la persona debe iniciar sesión después.
2. **Correo ya registrado al registrarse:**
   - **a)** **409** con "Ya existe una cuenta con ese correo. Inicia sesión o usa otro correo." Revela que el correo existe, mitigado por el límite de 5 registros por hora e IP. *(Recomendada: sin verificación de correo (D-23) no hay forma de avisar por mail, y un mensaje ambiguo deja a la persona sin saber qué hacer.)*
   - **b)** Respuesta genérica que no confirma si el correo existe. Exige la decisión 1.b y, sin correo real, el usuario no recibe ninguna pista.
3. **Bloqueo progresivo por cuenta en el login:**
   - **a)** **En la BD** (migración con `intentos_fallidos` y `bloqueado_hasta`): tras 5 fallos seguidos, bloqueo de 1 min, luego 5, 15 y 30 min como máximo; un login correcto reinicia el contador. Sobrevive a reinicios y funciona con varias instancias. *(Recomendada.)*
   - **b)** En memoria (`express-rate-limit` por correo): sin migración, pero se pierde al reiniciar el servidor y no sirve con más de una instancia.
4. **Sesiones simultáneas:**
   - **a)** **Varias** (celular y computador), con un **máximo de 5 activas**: al iniciar la sexta se revoca la más antigua. *(Recomendada: los emprendedores usan celular y computador.)*
   - **b)** Una sola: un login nuevo cierra la sesión anterior.
5. **Política de contraseña** (además del mínimo de 8 caracteres de STACK §7):
   - **a)** Entre 8 y 72 bytes (límite real de bcrypt), distinta del correo y fuera de una lista de ~100 contraseñas comunes incluida en el repo (p. ej. `12345678`, `password`, `contraseña`), siguiendo NIST SP 800-63B; sin exigir mayúsculas ni símbolos. *(Recomendada: protege de las contraseñas más probadas sin hacerle la vida difícil al usuario.)*
   - **b)** Solo entre 8 y 72 bytes.
6. **Protección CSRF en `refresh` y `logout`:**
   - **a)** `SameSite=Strict` **+** verificar que `Origin` (o `Sec-Fetch-Site: same-origin`) corresponda a `APP_ORIGIN`; si no, 403. *(Recomendada: defensa en profundidad si un navegador no respeta `SameSite`.)*
   - **b)** Solo `SameSite=Strict`.

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. El registro deja la sesión iniciada (201 con access token y cookie).
2. Correo ya registrado → 409 con mensaje claro.
3. Bloqueo progresivo en la BD (`intentos_fallidos`, `bloqueado_hasta`): 5 fallos → 1, 5, 15 y 30 min como máximo.
4. Hasta 5 sesiones activas por usuario; la sexta revoca la más antigua.
5. Contraseña de 8 a 72 bytes, distinta del correo y fuera de la lista de contraseñas comunes.
6. `SameSite=Strict` + verificación de `Origin` / `Sec-Fetch-Site` contra `APP_ORIGIN` en `refresh` y `logout`.

## Resultado
Implementada el 2026-12-17 en `pedro/0c-1-auth-backend`; revisión manual de Pedro OK; PR #7, aprobado y mergeado el 2026-12-17.

**Entregado**
- Módulo `src/modules/auth/` (rutas → servicio → repositorio; esquemas zod, política de contraseña, lista de contraseñas comunes y bloqueo progresivo) y `src/shared/auth/` (access token, refresh token, cookie, mismo origen, `requireAuth` y `requireRole`), `src/shared/audit/` y un reloj inyectable (`src/shared/clock.ts`).
- Migraciones `auth_bloqueo_login` (`intentos_fallidos`, `bloqueado_hasta`) y `sesiones_motivo_revocacion`.
- Configuración nueva: `JWT_ACCESS_EXPIRATION` / `JWT_REFRESH_EXPIRATION` convertidas a segundos, `BCRYPT_ROUNDS` ≥ 12 fuera de `test` y `APP_ORIGIN` (obligatoria en producción).
- OpenAPI con los 5 endpoints, esquemas y seguridad (`bearerAuth`, `refreshCookie`).
- Dependencias: `jsonwebtoken` 9.0.3 y `bcrypt` 6.0.0 (binario precompilado; funcionó en Windows sin compilar). `npm audit` sin vulnerabilidades.

**Verificación**
- `lint`, `typecheck` y `build` limpios; **106 pruebas** en verde (42 nuevas): unitarias de política, bloqueo, JWT (vencido, firma, audiencia, `alg: none`, rol inválido), HMAC, cookie y mismo origen; integración con PostgreSQL real de registro, login, bloqueo y su progresión, rotación, reutilización, límite de sesiones, logout, `requireAuth`/`requireRole`, límites por IP y ausencia de secretos en respuestas, logs y auditoría.
- En vivo con Playwright `request` contra la BD local: los 18 pasos del flujo (registro, 409, 422, me, rotación, 403 sin `Origin`, reutilización, 5 fallos → 429 con `Retry-After: 60`, logout). En Chrome real desde el frontend (5173 → 3000): la cookie `Secure` se guarda en `localhost`, no es visible desde JavaScript, viaja en `refresh` y `logout`, y rota. El límite de 5 registros por hora e IP también se activó en vivo. Log sin errores, warnings ni secretos. Los usuarios de prueba se borraron de la BD de desarrollo.

**Decisiones de implementación (dentro de lo aprobado)**
- Dos `refresh` simultáneos con el mismo token: el primero rota y el segundo recibe 401 **sin** revocar todo (es una carrera, no un robo). El frontend de 0C-2 debe serializar el refresh.
- Durante un bloqueo, el login responde 429 aunque la contraseña sea correcta.
- El registro ignora cualquier `role` enviado: siempre crea `admin_tienda`.
- Una migración de esta iteración ya estaba aplicada en local cuando se agregó el motivo de revocación; Prisma no permite que una IA ejecute `migrate reset`, así que el cambio va en una segunda migración en lugar de rehacer la primera.

**Pendiente**
- El límite por IP vive en memoria: se reinicia con el servidor y no se comparte entre instancias (con una sola instancia en Railway basta; el bloqueo por cuenta sí queda en la BD).
