# Sprint 01 · Iteración 1B-1 — API de tienda y onboarding
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #16 · **Rama:** `pedro/1b-1-api-tienda-onboarding`, creada desde `main` después del merge de 1A-1 (PR #15)
**Referencias:** RB-01, RB-05, RB-06, RB-07 · D-06, D-07, D-22 · mockup P2 (`onboarding_paso_1.html`) · `LINEAR_ESTRUCTURA` [1B-1] · spec 0B-1 (errores RFC 7807, Swagger) · spec 0C-1 (sesión, roles, auditoría) · STACK §7, §8 · `.cursorrules` §5, §8 · perfil API
---

## Objetivo
Que la emprendedora recién registrada pueda **crear su tienda y avanzar el onboarding de 4 pasos guardando lo que lleva**, con el plan gratuito asignado, un enlace único para su vitrina y su primer producto, para que 1B-2 solo tenga que dibujar las pantallas.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero crear mi tienda con el nombre, el rubro y mi WhatsApp, y que quede en el plan gratuito sin hacer nada más.
- **Como emprendedor/a**, quiero dejar el onboarding a medias y retomarlo en el paso donde quedé, con lo que ya había guardado.
- **Como emprendedor/a**, quiero agregar mi primer producto durante el onboarding.
- **Como emprendedor/a**, quiero que nadie más pueda ver ni cambiar mi tienda.

## Alcance
**Backend** (módulos `src/modules/stores/` y `src/modules/products/`, por capas: rutas, servicio, repositorio y esquemas). Todas las rutas exigen sesión y rol `admin_tienda`; la tienda es siempre la del usuario de la sesión (nunca un id en la URL).

1. **`POST /api/v1/stores`** — paso 1 (decisión 1): `name` (2–140), `category` (rubro del mockup) y `whatsapp`; `complete` (opcional, por defecto `true`; `false` = "Guardar y continuar después").
   - Crea la tienda con **slug único** (alcance 5), el **plan gratuito** y una **suscripción activa** sin fecha de fin (RB-01), en una transacción.
   - El WhatsApp se guarda en `usuarios.telefono` (decisión 2), normalizado a `+569XXXXXXXX`.
   - `estado_onboarding` queda en `paso_2` (o `paso_1` si `complete: false`).
   - 409 si el usuario ya tiene tienda; 422 con errores por campo.
2. **`GET /api/v1/stores/me`** — la tienda del usuario: datos, slug, rubro, WhatsApp, colores, métodos de pago, plan (código, nombre y límite), productos creados y publicados, `onboardingStatus`, `onboardingStep` (1–4, o `null` si está completo) y `activated` (D-22: onboarding completo y al menos 1 producto publicado). **404** si todavía no tiene tienda (la app muestra el paso 1).
3. **`PATCH /api/v1/stores/me/onboarding/:step`** (`step` 1–4) — guarda los datos del paso y, con `complete: true` (por defecto), avanza al siguiente:
   - **Paso 1:** nombre, rubro y WhatsApp (el slug no cambia al renombrar; se edita en 4D-1, D-06).
   - **Paso 2:** `primaryColor` y `secondaryColor` (`#RRGGBB`, opcionales; `null` los borra). Es opcional: se puede completar sin datos (decisión 4; el logo llega con Cloudinary en 2A-1).
   - **Paso 3:** sin datos; completarlo exige **al menos 1 producto** (D-22).
   - **Paso 4:** `paymentMethods` (`efectivo`, `transferencia`, `a_coordinar`; decisión 3); completarlo exige al menos uno y deja el onboarding `completo`.
   - No se puede saltar pasos: un paso posterior al pendiente responde **409** ("Completa primero el paso N"). Volver a un paso anterior guarda los datos sin retroceder el estado.
   - Responde la tienda actualizada (mismo formato que `GET /stores/me`).
4. **`GET /api/v1/stores/slug-availability?slug=`** — para la edición del slug (4D-1): `{ slug, available, suggestion? }`. Un slug con formato inválido o **reservado → 422**; ocupado por otra tienda → `available: false` con una sugerencia libre; el slug de la propia tienda cuenta como disponible.
5. **Slug (D-06, RB-06, decisión 6):** desde el nombre: minúsculas, sin tildes (ñ → n), guiones, 3–60 caracteres. Si choca con una palabra reservada o con otra tienda, se agrega un sufijo numérico (`-2`, `-3`…). Reservadas: rutas de la app y de la plataforma (`api`, `admin`, `login`, `registro`, `dashboard`, `productos`, `inventario`, `pedidos`, `reportes`, `cuenta`, `onboarding`, `terminos`, `privacidad`, `soporte`, `ayuda`, `t`, `www`, `app`, `static`, `assets`, `health`, `docs`, `digitalizatupyme`…). Ante una carrera por el mismo slug, se reintenta con el siguiente sufijo.
6. **`POST /api/v1/products`** — mínimo para el paso 3 (decisión 5): `name` (2–160), `priceClp` (entero ≥ 0, RB-07), `stock` (entero ≥ 0), `minimumStock` (opcional), `categoryId` (opcional, de la propia tienda) y `published` (por defecto `false`). Crea el producto, su inventario y un movimiento de `entrada` "Stock inicial" si el stock es mayor que 0. **Límite del plan (RB-01):** con el plan lleno responde 409 ("Llegaste al límite de 100 productos del Plan Gratuito"), contado bajo bloqueo de la fila de la tienda para que dos altas simultáneas no lo superen. 409 si el usuario aún no tiene tienda. 2A-1 lo amplía (imagen, lista, edición, filtros).
7. **Migración** `tiendas_metodos_pago` (decisión 3): `tiendas.metodos_pago text[] NOT NULL DEFAULT '{}'` con CHECK de valores permitidos. Migración nueva; no se edita la inicial.
8. **Rubros** (mockup P2): `panaderia`, `alimentos`, `ropa`, `artesania`, `belleza`, `servicios` y `otro`; se guarda el código y la API devuelve también la etiqueta. El seed demo pasa a `panaderia`.
9. **Auditoría** (`.cursorrules` §8): `store.create`, `store.onboarding_complete` y `product.create`, con actor, tienda y correlation id.
10. **Swagger** con los 5 endpoints nuevos.

## Seguridad y privacidad
- Autenticado y con rol por defecto (STACK §7). `admin_plataforma` recibe 403.
- **Acceso a recursos ajenos (BOLA):** no hay ids de tienda en la URL; un `categoryId` de otra tienda responde 404, igual que si no existiera. Prueba explícita con dos usuarios.
- Validación con zod de cuerpo y query (campos desconocidos se rechazan); montos y cantidades enteros (RB-07).
- El teléfono solo se devuelve a su dueña. Los logs no incluyen el cuerpo de las solicitudes.

## Riesgos
- **Carrera en el slug:** dos tiendas con el mismo nombre a la vez. Mitigación: índice único + reintento con el siguiente sufijo; se prueba en paralelo.
- **Carrera en el límite del plan:** mitigación con `SELECT … FOR UPDATE` sobre la tienda dentro de la transacción.
- **Contrato con 1B-2:** el formato de `GET /stores/me` lo consumirá la pantalla; se documenta en Swagger.

## Criterios de aceptación
1. `POST /stores` crea la tienda con slug, plan gratuito y suscripción activa; el WhatsApp queda en `usuarios.telefono`; un segundo `POST` responde 409.
2. Dos tiendas con el mismo nombre obtienen slugs distintos (`-2`), también creadas en paralelo; un nombre que es palabra reservada recibe sufijo; `slug-availability` con un slug reservado responde 422.
3. Guardado parcial: con `complete: false` se guardan los datos sin avanzar; `GET /stores/me` devuelve el paso pendiente y los datos guardados.
4. No se puede saltar pasos (409); el paso 3 exige 1 producto y el paso 4 un método de pago; al completar el 4 queda `completo`, y `activated` es verdadero solo con al menos 1 producto publicado.
5. `POST /products` crea producto, inventario y movimiento inicial; respeta el límite del plan (409) aun con altas en paralelo.
6. Un usuario no puede leer ni modificar la tienda o las categorías de otro (404); sin sesión 401; `admin_plataforma` 403.
7. Auditoría de creación de tienda, fin del onboarding y alta de producto.
8. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger con los endpoints; CI en verde; la suite E2E del frontend sigue en verde.

## Plan de pruebas
- **Unitarias:** generación del slug (tildes, ñ, símbolos, largo, reservadas, sufijos), normalización del WhatsApp, transición de estados del onboarding.
- **Integración (Supertest + PostgreSQL):** criterios 1–7, incluidas las carreras (slug y límite del plan con solicitudes en paralelo) y la migración (CHECK de `metodos_pago`).
- **En vivo:** el flujo completo contra la API de desarrollo (registro → tienda → pasos 1–4 → producto) y Swagger en `/api/v1/docs/`.

## Fuera de alcance
- Pantallas del onboarding (1B-2), logo con Cloudinary (2A-1), edición del slug y de los datos de la tienda (4D-1), lista y edición de productos (2A-1), categorías (2A-1).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. La tienda se crea al guardar el paso 1; sin tienda, `GET /stores/me` responde 404.
2. El WhatsApp del paso 1 se guarda en `usuarios.telefono`.
3. Migración nueva con `tiendas.metodos_pago` (efectivo, transferencia, a coordinar); al menos uno para completar el paso 4.
4. El paso 2 guarda solo colores y se puede omitir; el logo llega con Cloudinary.
5. `POST /products` mínimo en esta iteración, con el límite del plan; 2A-1 lo amplía.
6. El slug se genera desde el nombre con sufijo numérico; editarlo queda para Mi cuenta (4D-1).

## Resultado
Implementada el 2026-12-17 en `pedro/1b-1-api-tienda-onboarding` (issue #16); revisión manual de Pedro OK; PR #17, aprobado y mergeado el 2026-12-17. Cumplimiento de los criterios:

| # | Cómo se verifica |
|---|---|
| 1 | Integración (`tests/integration/stores.test.ts`): tienda con slug, plan gratuito y una suscripción `activa`; el WhatsApp queda en `usuarios.telefono` como `+569…`; el segundo `POST` responde 409. Si el mismo usuario envía dos `POST` en paralelo, se crea una sola tienda (201 + 409). Sin tienda, `GET /stores/me` responde 404; con datos inválidos, 422 por campo. |
| 2 | Integración: dos tiendas con el mismo nombre obtienen `…` y `…-2`; cuatro creadas en paralelo obtienen `…`, `-2`, `-3` y `-4`; "Admin" → `admin-2`; `slug-availability` responde 422 si el slug es reservado o está mal formado, disponible si es el propio y, si es ajeno, con sugerencia. Unitarias (`stores-rules.test.ts`): tildes, ñ, símbolos, largo, reservadas y sufijos. |
| 3 | Integración: `complete: false` en los pasos 1 y 2 guarda los datos sin avanzar; `GET /stores/me` devuelve el paso pendiente y lo guardado. |
| 4 | Integración: saltar al paso 4 → 409 "Completa primero el paso 2."; paso 3 sin productos → 409; paso 4 sin métodos → 422 en `paymentMethods`, y con un método desconocido → 422; métodos deduplicados y ordenados; al terminar, `completo` y `onboardingStep: null`. `activated` es verdadero solo con un producto publicado. |
| 5 | Integración: el producto se crea con su inventario y un movimiento `entrada` "Stock inicial" (no se crea si el stock es 0). Con 98 de 100 productos, 5 altas en paralelo → 2 × 201 y 3 × 409, y el total queda en 100. |
| 6 | Integración: una categoría de otra tienda responde 404, igual que una inexistente; un segundo usuario no ve ni modifica la tienda ajena (404); los 5 endpoints responden 401 sin sesión, y `admin_plataforma` recibe 403. |
| 7 | Integración: auditoría `auth.registro`, `store.create`, `product.create` y `store.onboarding_complete` (una sola vez, aunque se vuelva a guardar el paso 4), con el actor de la sesión. El CHECK `tiendas_metodos_pago_chk` rechaza valores fuera del catálogo y `NULL`. |
| 8 | Backend: lint y typecheck limpios, 161 pruebas (81 unitarias y 80 de integración), build y `npm audit` sin hallazgos. Frontend: 152 unitarias y E2E 53/53 (la demo se siembra con el rubro `panaderia`). Swagger con los 5 endpoints y la consola sin errores ni warnings (`docs/capturas/1B-1/swagger-stores.png`). En vivo contra la API de desarrollo: registro → 404 sin tienda → tienda → disponibilidad → salto de paso (409) → paso 2 → paso 3 sin producto (409) → producto → pasos 3 y 4 → `completo` y `activated: true`; sin sesión, 401. La CI se verifica en el PR. |

**Ajustes durante la implementación**
- **`Actor` en `shared/auth`:** `actorOf(req)` reúne el usuario de la sesión y el correlation id para los servicios que auditan (tiendas y productos).
- **Rubro como código:** `tiendas.rubro` guarda el código (`panaderia`) y la API devuelve `{ code, label }`. Un valor antiguo que no esté en el catálogo se devuelve como `null`.
- **Migración corregida en local:** la primera versión generada dejaba `metodos_pago` nullable. Como no había salido de la máquina, se deshizo solo en la BD de desarrollo (columna, CHECK y fila de `_prisma_migrations`) y se volvió a aplicar con `NOT NULL`. No se usó `migrate reset`.
- **Caché de Vitest 5:** la caché de módulos en disco (`fsModuleCache`) dejó de coincidir con el código y hacía fallar suites completas ("reading 'config'"). Se desactivó en ambos `vitest.config.ts`.
- **Nombre en las pruebas:** las pruebas de integración usan "Almacén La Esquina", porque la BD de prueba es compartida con las E2E y el seed demo no toca un slug `panaderia-dona-rosa` de otra cuenta.
- **`npm audit` del frontend:** aparecieron avisos moderados en dependencias de desarrollo (`@vue/test-utils` → `js-beautify` → `glob`/`minimatch`); el criterio de la CI (`--omit=dev --audit-level=high`) no encuentra nada. No se corrige aquí porque el arreglo propuesto baja `@vue/test-utils` a una versión anterior.
