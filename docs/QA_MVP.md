# QA integral del MVP
**Iteración:** 5A-1 (spec `docs/specs/sprint-05/iter-5A-1-qa-integral.md`, issue #50) · **Fecha de medición:** 2026-12-21 · **Entorno:** local (Windows 11, Node 24, PostgreSQL 17 en Docker)

Cada meta del entregable con su valor medido, su estado y cómo repetir la medición. Estados: ✅ cumple · ⚠️ cumple con una diferencia explicada · ❌ no cumple · 🕓 se mide en 5B-1 (necesita la app publicada).

## Resumen

| Meta | Valor medido | Estado |
|---|---|---|
| Cada tienda ve y cambia solo lo suyo | 57 de 57 rutas del OpenAPI clasificadas y probadas (102 casos) | ✅ |
| Pruebas de seguridad | 9 casos nuevos + los existentes de cabeceras, CORS, cookie, límites, 413 y 500 | ✅ |
| Secretos versionados | 0 (`.env` y patrones de claves en todos los archivos de git) | ✅ |
| `npm audit --omit=dev` | 0 vulnerabilidades en backend y frontend | ✅ |
| Accesibilidad (axe, WCAG 2.1 AA) a 390 px | 0 violaciones en 17 pantallas y 4 diálogos | ✅ |
| Recorrido solo con teclado | Entrar, crear un producto y aceptar un pedido sin mouse | ✅ |
| Lighthouse móvil: rendimiento > 90 | Landing 99–100 · login 98–99 · vitrina 96–98 | ✅ |
| Lighthouse móvil: accesibilidad > 95 | Landing 96 · login 96 · vitrina 100 | ✅ |
| Bundle inicial < 200 KB gzip | 86,5 KB (JS 77,9 + CSS 8,6) | ✅ |
| Cobertura backend ≥ 70 % | 95,7 % de líneas (516 pruebas) | ✅ |
| Cobertura frontend ≥ 75 % | 76,5 % de líneas (454 pruebas) | ✅ |
| Endpoints < 500 ms promedio con 20 tiendas a la vez | 10–52 ms por endpoint; 0 errores 5xx | ✅ |
| Login con 20 tiendas entrando en el mismo instante | 1.153 ms promedio (un login solo: 210 ms) | ⚠️ |
| E2E con la consola limpia | 142 de 142 | ✅ |
| Carga < 3 s en 4G real, disponibilidad y Sentry | — | 🕓 5B-1 |

## 1. Acceso cruzado entre tiendas
`backend/tests/integration/access-matrix.test.ts`, con tres actores: tienda A, tienda B y soporte (`admin_plataforma`).
- La matriz clasifica cada ruta del documento OpenAPI como pública, de la tienda o de soporte. Si aparece una ruta nueva sin clasificar, la prueba falla.
- Sin sesión, toda ruta privada responde **401**. Con el rol equivocado responde **403**.
- Con los ids de la otra tienda responde **404**, y una foto de la BD de la tienda B antes y después confirma que no cambió nada (productos, inventario, movimientos, pedidos, categorías, tickets).
- Las respuestas de A no contienen marcas de los datos de B, y la vitrina de B no acepta productos de A.
- **Resultado:** sin fugas ni cambios cruzados. No hubo nada que corregir.

## 2. Seguridad
| Control | Dónde se prueba |
|---|---|
| JWT con otro secreto, vencido, `alg: none`, otra audiencia o rol cambiado a mano → 401 | `security.test.ts` |
| Asignación masiva: rol en el registro, plan o slug en la tienda, tienda de un producto → 422 | `security.test.ts` |
| SQL y HTML en búsquedas y nombres se tratan como texto; ids malformados nunca dan 500 | `security.test.ts` |
| Sin `.env` versionados ni claves privadas o tokens reales en los archivos de git | `security.test.ts` |
| Cabeceras de Helmet, sin `x-powered-by`, CORS solo para el origen de la app | `app.test.ts` |
| Cuerpo > 1 MB → 413 · error no controlado → 500 sin stack · límite general → 429 | `app.test.ts` |
| Cookie de refresh `HttpOnly; Secure; SameSite=Strict`, rotación y detección de reuso | `auth.test.ts` |
| Login: 5 fallos bloquean 1 min y luego 5 min; límite por IP → 429 con `Retry-After` | `auth.test.ts` |

**Corregido en esta iteración:** apareció un aviso alto nuevo (GHSA-f763-mv98-7rv9) en `mysql2` 3.24.4, que llega por Prisma 7.10.1. Se fijó `mysql2` ^3.27.0 con `overrides` y ahora el audit da 0 en los dos lados.

**Anotado:** el frontend tiene 5 avisos moderados solo de desarrollo (`@vue/test-utils` → `js-beautify` → `editorconfig` → `minimatch`). No entran al build y la CI audita con `--omit=dev`. El arreglo que ofrece npm cambia versiones mayores, así que queda para cuando `@vue/test-utils` lo actualice.

## 3. Accesibilidad
`frontend/e2e/qa.spec.ts`, más los análisis por pantalla de cada iteración (1920, 1440 y 390 px).
- **axe a 390 px, sin scroll horizontal:**
  - públicas: landing, login, términos, privacidad, vitrina demo y 404;
  - de la tienda: paso 1 del onboarding, Inicio, productos (lista, nuevo y edición), inventario, pedidos (lista y nuevo), reportes y Mi cuenta;
  - de soporte: bandeja `/admin/soporte`;
  - diálogos: Administrar categorías, Configurar alertas, Reponer stock y Eliminar cuenta.
- **Teclado:** con solo `Tab`, texto y `Enter` se entra, se crea un producto desde el menú y se acepta un pedido.

## 4. Rendimiento
### Lighthouse (móvil, build de producción)
`npm run lighthouse` en `frontend/`. Informes HTML en `docs/capturas/5A-1/`. Dos corridas dieron valores dentro de estos rangos:

| Página | Rendimiento | Accesibilidad | Buenas prácticas | SEO | LCP |
|---|---|---|---|---|---|
| Landing `/` | 99–100 | 96 | 100 | 100 | 1,4 s |
| Login `/login` | 98–99 | 96 | 96 | 63 | 0,8 s |
| Vitrina `/t/panaderia-dona-rosa` | 96–98 | 100 | 100 | 100 | 2,4 s |

Lo que resta puntos es intencional:
- **Contraste del logotipo** (landing y login): la palabra "Pyme" en verde. WCAG 1.4.3 exime el texto que forma parte de un logotipo; por la misma razón, axe lo excluye en los E2E.
- **Login, buenas prácticas:** el 401 de `/auth/refresh` al abrir sin sesión. La app intenta recuperar la sesión con la cookie `HttpOnly`, que el navegador no puede leer, así que ese 401 es la respuesta correcta.
- **Login, SEO:** `robots.txt` excluye `/login` a propósito. No es una página para buscadores.

### Bundle inicial
`npm run bundle:size` en `frontend/`. Mide lo que `index.html` pide al abrir, con gzip: **86,5 KB** (JS 77,9 KB + CSS 8,6 KB). Cada pantalla se carga aparte, cuando se visita.

### Cobertura
`npm run coverage` en cada lado. El umbral está en `vitest.config.ts`, así que falla si se baja de la meta.
- **Backend:** 95,7 % de líneas, 84,7 % de ramas.
- **Frontend:** 76,5 % de líneas.
  - Partía en 67,4 %. Se agregaron pruebas de la bandeja de soporte, Mi cuenta (perfil y privacidad), categorías (diálogo y campo) y Configurar alertas.
  - La página `/design-system` queda fuera: solo existe en desarrollo y no entra al build.
  - Las páginas completas se cubren además con los 142 E2E.

### Carga "20× piloto"
`npm run load:pilot` en `backend/`. Levanta su propia API en el puerto 3399 contra la BD de prueba y no toca los servidores de desarrollo.
- **Escenario:** 20 tiendas a la vez × 5 rondas de un día de uso. Cada ronda: entrar, Inicio, productos, inventario, pedidos, registrar y aceptar un pedido, reporte, y un cliente que mira la vitrina y compra. Al terminar, las cuentas se borran.

| Endpoint | n | Prom. ms | p95 ms |
|---|---|---|---|
| `GET /dashboard` | 100 | 23 | 42 |
| `GET /products` | 100 | 20 | 29 |
| `GET /inventory` | 100 | 17 | 26 |
| `GET /orders` | 100 | 19 | 25 |
| `POST /orders` | 100 | 52 | 82 |
| `PATCH /orders/{id}/status` | 100 | 38 | 64 |
| `GET /reports/sales` | 100 | 19 | 27 |
| `GET /storefront/{slug}` | 100 | 14 | 22 |
| `POST /storefront/{slug}/orders` | 100 | 48 | 91 |
| `POST /auth/login` (20 a la vez) | 100 | 1.153 | 1.454 |
| `POST /auth/login` (uno solo) | 1 | 210 | — |

1.001 peticiones, 131 por segundo, **0 errores 5xx**.

**⚠️ Login:**
- **Causa:** la contraseña se verifica con bcrypt de 12 rondas, el mínimo de seguridad del STACK, que cuesta unos 200 ms de CPU por intento. Con 20 logins en el mismo instante, Node los encola en su pool de 4 hilos y el promedio sube a ~1,1 s.
- **Uso real:** es el peor caso. En el piloto las tiendas no entran todas en el mismo segundo, y la sesión se renueva sin contraseña (refresh) durante 7 días.
- **Decisión:** no se bajan las rondas. Si en producción hiciera falta, la opción es subir `UV_THREADPOOL_SIZE` según los núcleos del servidor, sin tocar la seguridad.

**Diferencias con producción:**
- el script corre con `NODE_ENV=test` solo para apagar el límite por IP, porque las 20 tiendas salen de la misma IP;
- el resto del código es el mismo;
- la medición en el servidor publicado queda para 5B-1.

## 5. Observaciones de los E2E
- **Límite de sesiones en las pruebas:** la cuenta demo admite 5 sesiones activas, y varias pruebas la usan en paralelo. Al principio `qa.spec.ts` también la usaba y eso hacía fallar a otras pruebas. Ahora crea su propia tienda con datos.
- **Un 500 intermitente:**
  - **Qué pasó:** en 1 de 5 corridas completas apareció un 500 en `/api/v1/auth/refresh` a través del proxy de Vite del servidor de pruebas.
  - **Lo que se descartó:** no quedó rastro en el log de la API ni en el de PostgreSQL. Tampoco se reprodujo con 400 peticiones simultáneas contra la API y refresh en paralelo, ni en 3 corridas completas más, ni repitiendo 3 veces las pruebas que usan la cuenta demo.
  - **Causa probable:** el proxy de desarrollo de Vite responde 500 cuando se corta la conexión con la API. Se vio así en el log del servidor de desarrollo con `ECONNREFUSED`; en las pruebas sería un `ECONNRESET` por keep-alive.
  - **Producción:** ahí el proxy es el rewrite de Vercel, no Vite. Se vigilará en 5B-1 con Sentry.

## 6. Se mide en 5B-1
- Carga de la vitrina < 3 s en una red 4G real (Lighthouse sobre la URL publicada).
- Disponibilidad (uptime) y errores en Sentry durante el piloto.
- `npm run load:pilot` contra la API publicada, si el plan del hosting lo permite.

## Cómo repetir todo
```bash
docker compose up -d db
cd backend  && npm ci && npm run coverage && npm run load:pilot && npm audit --omit=dev
cd frontend && npm ci && npm run coverage && npm run bundle:size && npm run lighthouse && npm run test:e2e
```
