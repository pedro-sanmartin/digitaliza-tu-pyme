# Sprint 00 · Iteración 0B-1 — Backend base (Express + Prisma + migración del ER)
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · **Issue:** #4 · **Rama:** `pedro/0b-1-backend-base`
**Referencias:** `docs/diagramas/Diagrama Entidad-Relacion…pdf` · STACK §3.2, §4, §5, §7, §10, §13 · ADR-0001, ADR-0002 · `.cursorrules` §1, §3, §7, §8, §9 · D-07, D-08, D-11, D-20, D-25 · perfil API
---

## Objetivo
Dejar funcionando la API en `backend/` con su estructura por capas, la base de datos PostgreSQL con **el ER completo migrado** y la infraestructura transversal: configuración validada, errores RFC 7807, logs con correlation ID, cabeceras de seguridad, límite de frecuencia, health checks y OpenAPI. **Sin endpoints de negocio** (auth y tiendas llegan en 0C-1 y 1B-1).

## Historias de usuario (por rol)
- **Como equipo (Pedro + IA)**, quiero una API base con convenciones resueltas (errores, logs, validación, config), para que cada iteración agregue solo su dominio.
- **Como operador (5B-1)**, quiero `/health/live` y `/health/ready`, para que Railway y UptimeRobot sepan si la API y la BD responden.
- **Como emprendedor/a** (indirecto), quiero que mis datos vivan en una BD con reglas de integridad (precios enteros ≥ 0, slug único), para que no se corrompan.

## Alcance
**Backend**
1. **Proyecto** `backend/`: Node 24, ESM, TypeScript `strict`, Express 5, `tsx` para desarrollo y `tsc` para el build. Scripts `dev`, `build`, `start`, `typecheck`, `lint`, `test`, `db:migrate`, `db:deploy`. ESLint con la misma base que el frontend.
2. **Estructura** (STACK §5): `src/app.ts` (arma la app, testeable sin puerto), `src/server.ts` (escucha y apagado ordenado), `src/config/env.ts`, `src/shared/{http,middleware,logger,db}`, `src/modules/health/`.
3. **Configuración** validada con zod al arrancar. En `production` la app **no arranca** si `JWT_SECRET` o `JWT_REFRESH_SECRET` son los de ejemplo, miden menos de 32 bytes o son iguales. En Windows se usa `process.exitCode`.
4. **Prisma 7.10.1** (fijado exacto: la etiqueta `latest` de npm es 8.0 RC) con `prisma.config.ts`, el generador `prisma-client` y el adaptador `@prisma/adapter-pg`. Modelos en inglés mapeados al ER en español (D-20).
5. **Migración `init`** con las 13 tablas del ER (ver Modelo de datos), claves foráneas, índices, unicidades y restricciones `CHECK`. Incluye en la misma migración los **2 planes obligatorios** (no demo):
   - `gratuito`: $0, 100 productos (D-07), sin reportes avanzados (D-08).
   - `emprendedor`: $9.990 (RB-02), límite según la decisión 4, con reportes avanzados.
6. **Middleware**, en este orden:
   - correlation ID (`x-correlation-id` de entrada si es válido, si no uno nuevo; siempre en la respuesta);
   - `pino-http` con redacción de `authorization`, `cookie`, `set-cookie` y campos `password*`;
   - `helmet` para API (CSP `default-src 'none'; frame-ancestors 'none'`), sin `x-powered-by`;
   - CORS solo si `CORS_ORIGIN` está definido (local);
   - `express.json` con límite de 1 MB;
   - rate limit base por IP (300 req / 15 min; los límites estrictos de auth llegan en 0C-1);
   - 404 en RFC 7807;
   - manejador de errores en RFC 7807: `application/problem+json`, sin stack al cliente, con `correlationId`; los `ZodError` responden 422 con la lista de campos.
7. **Health**: `GET /health/live` responde 200 sin tocar la BD. `GET /health/ready` responde 200 si `SELECT 1` funciona en menos de 2 s, y 503 en RFC 7807 si no.
8. **OpenAPI** según la decisión 5: documento de `/health/*` y del formato de error, con Swagger UI en `/api/v1/docs` **solo en desarrollo**. El prefijo `/api/v1` queda montado para los módulos futuros.
9. **CI**: el job `backend` ejecuta `npm ci`, `lint`, `typecheck`, `prisma migrate deploy`, `test`, `build` y `npm audit --omit=dev --audit-level=high` contra PostgreSQL 17 como service container.
10. **Base de datos local** según la decisión 1, documentada en el README.

**Frontend:** no aplica. **Datos demo:** no aplica (0E-1).

## Modelo de datos
Las 13 tablas y columnas del ER se migran tal cual. Lo que el diagrama no define se resuelve así:

| Aspecto | Resolución |
|---|---|
| Tipos de fecha | `timestamptz` (todo en UTC, `.cursorrules` §3); el ER dice `timestamp` |
| IDs | `uuid` con `gen_random_uuid()` en la BD; `planes.id` y `categorias.id` quedan `serial` como en el ER |
| `creado_en` / `actualizado_en` | `default now()` y `@updatedAt` |
| Unicidad | `usuarios.email`; `tiendas.slug` (RB-06); `planes.codigo`; `inventarios.producto_id` (1:1 con producto); `(tienda_id, nombre)` en `categorias`; `(tienda_id, sku)` en `productos`; `(tienda_id, codigo_orden)` en `ventas`; `(pasarela, referencia_externa)` en `pagos` (idempotencia); `tiendas.usuario_id` según la decisión 6 |
| Índices | `tienda_id` en todas las tablas que lo tienen; `(tienda_id, estado)` en `ventas`; `(tienda_id, publicado)` en `productos`; `creado_en` en `ventas` y `movimientos_inventario` |
| `CHECK` | Montos CLP `>= 0` (RB-07); `cantidad > 0` en `detalle_ventas`; stock `>= 0`; `puntaje` entre 0 y 10; estados, roles, tipos y pasarelas restringidos a sus valores (decisión 3) |
| Valores de estado | `ventas.estado`: nuevo, en_preparacion, despachado, entregado, cancelado (RB-04) · `usuarios.rol`: admin_tienda, admin_plataforma · `movimientos_inventario.tipo`: entrada, salida, ajuste · `suscripciones.estado`: activa, vencida, cancelada · `pagos.estado`: pendiente, aprobado, rechazado · `pagos.pasarela`: webpay, mercadopago · `tiendas.estado_onboarding`: paso_1 … paso_4, completo |
| Nulos | `pagos.venta_id` y `pagos.suscripcion_id` nulos, con un `CHECK` que exige uno de los dos (D-11); `productos.categoria_id`, `sku`, `imagen_url`, `logo_url` y los datos opcionales del cliente son nulos |
| Borrado | `RESTRICT` por defecto (no se pierde historial de pedidos); `CASCADE` solo de `productos` a `inventarios` → `movimientos_inventario` |
| Tablas fuera del ER | Según la decisión 2 |

## API
| Método | Ruta | Rol | Respuesta |
|---|---|---|---|
| GET | `/health/live` | público (STACK §7) | 200 `{ "status": "ok" }` |
| GET | `/health/ready` | público | 200 `{ "status": "ok", "db": "ok" }` · 503 problem+json |
| GET | `/api/v1/docs` | solo desarrollo | Swagger UI |
| * | cualquier otra | — | 404 problem+json |

Formato de error (RFC 7807): `{ type, title, status, detail, instance, correlationId }` + `errors[]` en 422.

## Seguridad y privacidad
- Ninguna ruta devuelve datos. Los health checks no exponen versión, host ni detalles de la BD.
- Secretos solo por variables de entorno; el arranque en producción falla con secretos débiles. `.env` no se versiona.
- Logs sin contraseñas, tokens, cookies ni cuerpos de petición.
- `helmet`, sin `x-powered-by`, body ≤ 1 MB, rate limit base y `trust proxy` configurable para Railway (`TRUST_PROXY`).
- Restricciones `CHECK` y unicidades en la BD como segunda línea de defensa de RB-06 y RB-07.

## Riesgos
- **Prisma 7 es reciente** y cambia la configuración (adaptador obligatorio, nuevo generador): se fija la versión exacta y se valida en CI.
- **El ER no trae sesiones ni auditoría**: si no se agregan aquí, 0C-1 deberá hacer una segunda migración (decisión 2).
- **Docker apagado o PostgreSQL 18 en uso por otros proyectos**: se usa una BD aislada (decisión 1).
- **Estados en texto libre**: sin `CHECK` un valor mal escrito entraría a la BD (decisión 3).

## Criterios de aceptación
1. `npx prisma migrate deploy` sobre una BD vacía crea las 13 tablas del ER con sus columnas, FKs, índices, unicidades y `CHECK`, y deja los 2 planes cargados (verificado contra `information_schema` en un test).
2. Insertar un precio negativo, una cantidad 0, un estado inválido o un slug repetido falla en la BD (tests de integración).
3. `GET /health/live` → 200; `GET /health/ready` → 200 con la BD arriba y **503** problem+json con la BD caída.
4. Un error no controlado responde 500 `application/problem+json` sin stack y aparece en el log con el mismo `correlationId` que la respuesta.
5. Una ruta inexistente responde 404 problem+json; un body inválido según zod responde 422 con `errors[]`; un body > 1 MB responde 413.
6. La respuesta incluye `x-correlation-id` (eco del recibido si es válido) y las cabeceras de `helmet`; no incluye `x-powered-by`.
7. Con `NODE_ENV=production` y un `JWT_SECRET` de ejemplo, corto o igual al de refresh, la app no arranca y explica cuál variable falla (sin mostrar su valor).
8. Swagger UI responde en desarrollo y da 404 en producción.
9. Los logs no contienen `authorization`, `cookie` ni contraseñas (test sobre la salida de pino).
10. **Calidad:** `lint`, `typecheck`, `test` (unitarias + integración con PostgreSQL real) y `build` limpios; job `backend` de la CI en verde; verificación en vivo del servidor contra la BD real (health, 404, 422, errores, correlation ID) con logs sin errores ni warnings; frontend sin cambios y su CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):** validación de config (casos de producción débiles), constructor de problem+json, middleware de correlation ID, redacción del logger.
- **Integración (Vitest + Supertest + PostgreSQL real):** health (BD arriba y caída), 404, 422, 413, 500, cabeceras; esquema contra `information_schema`; `CHECK` y unicidades con inserciones inválidas; planes cargados.
- **En vivo:** levantar `npm run dev` contra la BD local y recorrer las rutas con peticiones HTTP reales (Playwright `request`), revisando respuesta y log de cada una.
- **Negativos:** BD caída, secreto débil en producción, body enorme, JSON mal formado (400), correlation ID inválido (se reemplaza).

## Fuera de alcance
- Registro, login, JWT y sesiones (0C-1); tiendas y onboarding (1B-1); seed demo (0E-1).
- Sentry, despliegue en Railway y backups (5B-1).
- Tipos compartidos entre frontend y backend (se resuelven en 0C-2, cuando el frontend consuma la API).

## Decisiones para aprobar
1. **Base de datos local:**
   - **a)** **PostgreSQL 17 en Docker** con un `docker-compose.yml` en la raíz, puerto **5433** y volumen propio. *(Recomendada: misma versión que Railway y la CI, aislada de tu PostgreSQL 18. Requiere abrir Docker Desktop, que hoy está apagado.)*
   - **b)** Usar tu PostgreSQL 18 local (servicio de Windows) creando las bases `digitalizatupyme` y `digitalizatupyme_test`. Sin Docker, pero con otra versión mayor que producción y compartido con tus otros proyectos; necesito la contraseña del usuario administrador.
2. **Tablas y columnas que el ER no tiene pero las reglas exigen:**
   - **a)** Agregarlas **ahora** en la migración `init`: `usuarios.consentimiento_fecha` (RB-08 pide guardar la fecha), tabla `sesiones` (refresh token hasheado, revocable, STACK §7) y tabla `auditoria` (actor, fecha, entidad, valor anterior/nuevo y motivo, `.cursorrules` §8). Se documentan como extensión del ER. *(Recomendada: una sola migración base y 0C-1 se enfoca en la lógica.)*
   - **b)** Migrar solo el ER exacto y agregar cada tabla en la iteración que la use (0C-1 sesiones y consentimiento; auditoría en la primera acción auditada).
3. **Valores de estado, rol y tipo:**
   - **a)** Columnas `varchar` como dice el ER **+ restricciones `CHECK`** con los valores permitidos + validación zod. *(Recomendada: respeta el ER y agregar un estado es solo cambiar el `CHECK`.)*
   - **b)** Tipos `enum` de PostgreSQL (enums de Prisma). Más tipado, pero se aparta del ER y cada cambio de valores exige una migración más delicada.
4. **Límite de productos del Plan Emprendedor** (RB-01 solo define el gratuito):
   - **a)** **Sin límite**: `limite_productos` admite `NULL` = ilimitado. *(Recomendada: es lo que se suele vender en un plan pagado y no exige inventar un número.)*
   - **b)** Un número fijo que tú definas (p. ej. 1.000).
5. **Documentación OpenAPI:**
   - **a)** **Generarla desde los esquemas zod** con `@asteasolutions/zod-to-openapi` 9.x + `swagger-ui-express` 5.x (2 dependencias nuevas). *(Recomendada: un solo origen para validación y documentación; no se desincroniza.)*
   - **b)** Un `openapi.yaml` escrito a mano + `swagger-ui-express`. Una dependencia menos, pero hay que mantenerlo en paralelo.
6. **Tiendas por usuario:**
   - **a)** **Una tienda por usuario** en el MVP (`tiendas.usuario_id` único). *(Recomendada: el onboarding, el dashboard y los planes asumen una sola tienda.)*
   - **b)** Varias tiendas por usuario, como permite el ER (1:N). Obliga a un selector de tienda en toda la app.

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. PostgreSQL 17 en Docker (`docker-compose.yml`, puerto 5433).
2. `usuarios.consentimiento_fecha`, tabla `sesiones` y tabla `auditoria` en la migración `init` (extensión documentada del ER).
3. `varchar` + `CHECK` + zod para estados, roles y tipos.
4. Plan Emprendedor sin límite de productos (`limite_productos` nulo).
5. OpenAPI generada desde zod (`@asteasolutions/zod-to-openapi` + `swagger-ui-express`, solo en desarrollo).
6. Una tienda por usuario (`tiendas.usuario_id` único).

## Resultado
Implementada el 2026-12-17 en `pedro/0b-1-backend-base` (pendiente de revisión manual y PR).

**Entregado**
- `backend/`: Express 5 + TS `strict` + ESM. `src/app.ts` (`createApp` con dependencias inyectables: logger, ping a la BD, rate limit), `src/server.ts` (apagado ordenado con SIGINT/SIGTERM y `process.exitCode`), `src/config/env.ts`, `src/shared/{db,http,logger,middleware,openapi}`, `src/modules/health/`.
- Prisma 7.10.1 + `@prisma/adapter-pg`; migración `20261217145830_init` con las 13 tablas del ER, `sesiones`, `auditoria` y `usuarios.consentimiento_fecha`: 21 FK, 24 `CHECK` propios, unicidades e índices; los 2 planes insertados.
- `docker-compose.yml` (raíz): PostgreSQL 17 en `127.0.0.1:5433` con las BD `digitalizatupyme` y `digitalizatupyme_test`.
- CI: el job `backend` corre lint, typecheck, `migrate deploy`, tests, build y `npm audit` contra `postgres:17`.

**Verificación**
- `lint`, `typecheck`, `build` limpios; **57 pruebas** (6 archivos) en verde: unitarias de config, problem+json, correlation ID y redacción; integración con PostgreSQL real (health arriba, caída y lenta; 404, 400, 413, 422, 429, 500; cabeceras; CORS; Swagger por entorno; esquema contra `information_schema` y `pg_indexes`; `CHECK`, unicidades y borrados).
- En vivo (`npm run dev` + `request` de Playwright contra la BD local): health 200, 404, 400, 413, eco y reemplazo del correlation ID, cabeceras, CORS, Swagger UI sin mensajes en consola; `/health/ready` 503 al detener el contenedor y 200 al volver; producción con secretos débiles no arranca y lista cada variable; Swagger 404 en producción. Log sin errores ni warnings salvo el `warn` esperado del 503, sin cabeceras ni cuerpos.

**Decisiones de implementación (dentro de lo aprobado)**
- Errores con `type: about:blank` y títulos en español; los 5xx quedan en el log de la petición con el mismo `correlationId` y el stack solo en el log.
- Un 503 se registra como `warn` (dependencia caída, esperable); los demás 5xx como `error`.
- La config informa **todos** los problemas a la vez (incluidos los secretos de producción aunque falten otras variables).
- Swagger UI sin validador en línea (el documento no sale a `validator.swagger.io`) y con una CSP propia solo en `/api/v1/docs`.
- `npm test` borra y migra `digitalizatupyme_test` (se niega a correr contra una BD cuyo nombre no termine en `_test`).

**Pendiente**
- El apagado ordenado no se pudo probar con señales en Windows (Git Bash no entrega SIGINT a Node); se valida en Railway (Linux) en 5B-1.
