# Stack tecnológico — DigitalizaTuPyme

**Estado:** Fase 0 aprobada (D-01…D-25 adoptadas, 2026-12-16, Pedro San Martín) · **Fecha:** 2026-12-16 · **Metodología:** `docs/ESTANDAR_DESARROLLO_SDD_IA.md`
Las decisiones abiertas que afectan este documento se indican como `D-xx` (ver `docs/DECISIONES.md`).

---

## 1. Clasificación (estándar §2)

| Pregunta | Respuesta |
|---|---|
| **Tipo** | Web SPA + API REST propia |
| **Datos** | Con datos personales: emprendedores (nombre, correo, teléfono, contraseña con hash) y clientes finales (nombre, correo, teléfono en pedidos). Datos de pago: referencias de transacciones de WebPay y Mercado Pago (**nunca** datos de tarjeta; los custodian las pasarelas) |
| **Uso** | Administrativo: el microemprendedor gestiona su tienda, catálogo, inventario, pedidos y reportes |
| **IA** | No usa (la generación de descripciones con IA del entregable §8.1 queda fuera del MVP; si entra, se activa el perfil IA) |
| **Usuarios** | Público general: microemprendedores chilenos (25–55 años, habilidades digitales básicas) + clientes finales de sus tiendas (anónimos, D-09) + equipo interno de soporte (D-10) |
| **Despliegue** | PaaS: Vercel (frontend) + Railway (API + PostgreSQL gestionado) |
| **Mercado y regulación** | Chile. **Ley 19.628** sobre protección de la vida privada (y su reforma por la Ley 21.719, que entra en vigencia de forma escalonada; se verifica en el QA). Pagos vía Transbank y Mercado Pago, que asumen PCI DSS |
| **Nivel de riesgo** | **N2 Medio** (datos personales, clientes externos y pagos) |
| **Perfiles activos** | **WEB + API**. No aplican MOVIL, HEALTH, IMAGING, IA ni REG |

**Artefactos N2 (estándar §2.4):**

| Artefacto | Ubicación | Estado |
|---|---|---|
| `CLAUDE.md` + `.cursorrules` | raíz | ✔ Fase 0 |
| `STACK_TECNOLOGICO.md` (con clasificación) | `docs/` | ✔ Fase 0 |
| `PLAN_SPRINTS.md` | `docs/` | ✔ Fase 0 |
| `DECISIONES.md` | `docs/` | ✔ Fase 0 |
| Specs por iteración | `docs/specs/sprint-XX/` | 0A-1 aprobada e implementada |
| `LINEAR_ESTRUCTURA.md` (tarjetas para GitHub Issues, D-02) | `docs/` | ✔ Fase 0 |
| README + `.env.example` | raíz, `frontend/`, `backend/` | ✔ Fase 0 |
| CI (build, lint, typecheck, tests, audit) | `.github/workflows/ci.yml` | ✔ Fase 0 |
| ADR | `docs/adr/` | ADR-0001..0003 |
| `DEMO.md` + datos demo | `docs/DEMO.md`, `backend/prisma/seed.ts` | 0E-1 |
| Informe de QA | `docs/QA_MVP.md` | 5A-1 |
| Manual de operación | `deploy/README.md` | 5B-1 |
| `THREAT_MODEL.md` (breve) + clasificación de datos | `docs/THREAT_MODEL.md` | ✔ Fase 0 |
| SBOM / escaneo de dependencias | `npm audit` en CI (recomendado N2) | ✔ Fase 0 |

---

## 2. Contexto del sistema

**Actores y roles**

| Actor | Rol técnico | Autenticación | Puede |
|---|---|---|---|
| Microemprendedor | `admin_tienda` | Correo + contraseña (JWT) | Gestionar **solo su** tienda, productos, inventario, pedidos, reportes, plan y tickets |
| Cliente final | ninguno (anónimo, D-09) | No | Ver la vitrina publicada `/t/:slug` y crear un pedido |
| Equipo de soporte | `admin_plataforma` (D-10) | Correo + contraseña | Ver y gestionar tickets; sin acceso a datos de pedidos de las tiendas |

**Sistemas externos:** WebPay Plus (Transbank, integración), Mercado Pago (sandbox, Checkout Pro + webhook), Cloudinary (imágenes), Sentry (errores), UptimeRobot (disponibilidad), Google Analytics 4 (comportamiento, con consentimiento).

**Datos principales (ER):** `usuarios`, `planes`, `tiendas`, `suscripciones`, `categorias`, `productos`, `inventarios`, `movimientos_inventario`, `ventas` (= pedidos), `detalle_ventas`, `pagos`, `tickets_soporte`, `encuestas_nps`.

**Flujos críticos:** registro con consentimiento → onboarding de 4 pasos → publicar productos → compartir vitrina → recibir y gestionar pedidos → ver reportes → upgrade al Plan Emprendedor con pago sandbox.

**Límites del MVP:** sin dinero real (D-03), sin cobro de pedidos por pasarela (D-11), sin notificaciones externas (D-17) y sin app móvil (la web es responsive).

**Stock y pedidos (D-21 c):** al crear un pedido se valida el stock sin reservarlo; el stock se descuenta al pasar a `despachado`, revalidando en una transacción. Cancelar (solo desde `nuevo` o `en_preparacion`) no mueve stock.

**Activación (D-22):** 4 pasos de onboarding completos (datos del negocio, logo y colores, primer producto, método de pago) + al menos 1 producto publicado.

---

## 3. Stack con versiones y justificación

Versiones verificadas en npm y nodejs.org el **2026-12-16**. Se fijan con `^` en `package.json` y se reproducen con `package-lock.json`.

### 3.1 Frontend (`frontend/`)

| Pieza | Versión | Por qué |
|---|---|---|
| Vue 3 (Composition API + `<script setup>`) | 3.5.x | Definido por el entregable. Curva de aprendizaje baja para un equipo de 3, SFC con TypeScript de primera clase, bundle pequeño (meta < 200 KB gz). **Frente a React:** el líder técnico ya lo domina (entregable §1.2) y Vue trae router y estado oficiales, así que hay menos decisiones |
| Vite | 8.4.x | Bundler oficial del ecosistema Vue, HMR instantáneo y build optimizado |
| TypeScript (`strict`) | 6.0.x | Tipado estricto exigido por el estándar. Se mantiene 6.x: TypeScript 7.0 (compilador nativo) es reciente y `vue-tsc` se valida primero en 6.x |
| vue-tsc | 3.4.x | Typecheck de los SFC (`npm run typecheck`) |
| Tailwind CSS v4 (`@tailwindcss/vite`) | 4.3.x | Tokens en `@theme`, CSS sin runtime y mobile-first. **Frente a shadcn-vue o HeroUI:** ver ADR-0003 |
| Vue Router | 4.6.x | Router oficial. **Nota:** ya existe Vue Router 5.x; se mantiene 4.x (instalado en el scaffold) y la migración se evalúa con un ADR si aporta |
| Pinia | 4.1.x | Store oficial de Vue; solo para estado global (sesión y UI) |
| Iconos | `@lucide/vue` 1.x (D-12) | Una sola librería de iconos, *tree-shakeable*. `lucide-vue-next` está deprecado |
| Datos remotos | `@tanstack/vue-query` 5.x (D-15) | Caché, reintentos e invalidación; facilita los 4 estados |
| Observabilidad | `@sentry/vue` 11.x | Errores del cliente con release y entorno |

### 3.2 Backend (`backend/`, creado en 0B-1)

| Pieza | Versión | Por qué |
|---|---|---|
| Node.js LTS | 24.x (D-16) | LTS activo hasta abril de 2028; el mismo en local, CI y Railway (`.nvmrc`, `engines`) |
| Express | 5.x | Definido por el entregable. Maduro, minimalista y con soporte nativo de `async` en v5. **Frente a NestJS:** menos capas y menos curva para un MVP de 3 personas; la modularidad se logra por carpetas de dominio |
| TypeScript (`strict`) | 6.0.x | Igual que el frontend; ejecución en desarrollo con `tsx` 4.x |
| Prisma ORM + `@prisma/client` + `@prisma/adapter-pg` (`pg` 8.x) | 7.10.1 exacta (la etiqueta `latest` de npm es 8.0 RC) | Esquema declarativo, migraciones versionadas y cliente tipado. Prisma 7 exige `prisma.config.ts`, el generador `prisma-client` y un adaptador de driver. `overrides` fija `effect` 3.22.6 y `mysql2` ^3.27.0 (corrigen vulnerabilidades altas de dependencias de Prisma; `mysql2` desde 5A-1). **Frente a TypeORM y Drizzle:** ver ADR-0002 |
| PostgreSQL | 17 (gestionado en Railway) | Definido por el entregable; relacional, con backups gestionados |
| zod | 4.x | Validación de entrada, configuración (`src/config/env.ts`) y contratos (DTO) con tipos inferidos |
| `@asteasolutions/zod-to-openapi` + `swagger-ui-express` | 9.x + 5.x | OpenAPI 3.1 generado desde los esquemas zod; Swagger UI solo en desarrollo (`/api/v1/docs/`) (decisión 5.a, 0B-1) |
| cors | 2.x | Solo en local, cuando `CORS_ORIGIN` está definido |
| jsonwebtoken | 9.x | Access token JWT firmado (HS256) |
| bcrypt | 6.x | Hash de contraseñas (costo `BCRYPT_ROUNDS`, mínimo 12) |
| helmet | 9.x | Cabeceras de seguridad |
| express-rate-limit | 8.x | Límite de frecuencia por IP y por cuenta en auth |
| pino (+ pino-http) | 10.x | Logs JSON estructurados con correlation ID |
| `transbank-sdk` | 6.x | WebPay Plus en ambiente de integración |
| `mercadopago` | 3.x | Checkout Pro sandbox + webhook firmado |
| `cloudinary` | 2.x | Firma de subidas desde el servidor (D-05) |
| `@sentry/node` | 11.x | Errores del servidor |

### 3.3 Pruebas

| Pieza | Versión | Uso |
|---|---|---|
| Vitest (+ `@vue/test-utils` 2.x, `jsdom` 31.x) | 5.x | Unitarias e integración, en frontend y backend (API + PostgreSQL real en CI). Frontend: `npm run test` (0A-1) |
| `@vitest/coverage-v8` | 5.x (igual a Vitest) | Cobertura con el proveedor oficial de Vitest: `npm run coverage` en los dos lados, con umbral (backend ≥ 70 %, frontend ≥ 75 %) (5A-1) |
| Playwright (`@playwright/test`) | 1.66.x | E2E con guardia de consola y capturas a 1920 / 1440 / 390 px. `npm run test:e2e` (0A-1), en CI con Chromium |
| `@axe-core/playwright` | 4.x | Accesibilidad WCAG 2.1 AA |
| `lighthouse` (paquete oficial de Google, dev) | 13.x | Rendimiento, accesibilidad, buenas prácticas y SEO en móvil sobre el build de producción. `npm run lighthouse` local, no en CI (1A-1, decisión 5.a) |
| ESLint + `eslint-plugin-vue` 10.x + `typescript-eslint` 8.x | 10.x | Lint con config plana (`eslint.config.js`) + `scripts/check-tokens.mjs` (0 colores sueltos). `npm run lint` (0A-1) |

### 3.4 Infraestructura y operación
Vercel (frontend, previews por PR) · Railway (API + PostgreSQL con backups) · GitHub Actions (CI) · Sentry · UptimeRobot · Google Analytics 4.

---

## 4. Arquitectura

Coherente con `docs/diagramas/Diagrama de arquitectura del sistema…pdf`. **Monolito modular sobre PaaS** (ADR-0001).

```
Usuario (microemprendedor · cliente final, móvil 4G/5G o escritorio)
   │ HTTPS
   ▼
Frontend SPA Vue 3 ─── Vercel (CDN/hosting) ─── rewrite /api/* (D-24)
   │ JSON + JWT (Authorization: Bearer) · cookie refresh HttpOnly
   ▼
Backend API REST /api/v1 ─── Railway (Node + Express)
   │  rutas → controladores delgados → servicios (reglas RB-xx) → repositorios (Prisma)
   │  middleware: correlation-id · helmet · rate-limit · auth · zod · errores RFC 7807
   ▼
PostgreSQL (Railway, backups diarios)
   │
Servicios externos: WebPay (Transbank) · Mercado Pago (webhooks) · Cloudinary ·
                    Sentry · UptimeRobot · Google Analytics
```

**Módulos de dominio del backend:** `auth`, `stores` (tiendas, onboarding, slug), `plans` (planes, suscripciones y límites), `catalog` (categorías y productos), `inventory` (stock, movimientos y alertas), `orders` (pedidos, detalle y estados), `reports`, `payments` (WebPay y Mercado Pago, webhooks, conciliación), `support` (tickets y NPS), `storefront` (vitrina pública de solo lectura + creación de pedidos), `health`.

**Flujo de datos:** el frontend nunca habla con la BD ni con las pasarelas usando secretos. Las pasarelas notifican al backend (retorno de WebPay o webhook firmado de Mercado Pago), el backend concilia de forma idempotente y actualiza `pagos` y `suscripciones`.

---

## 5. Estructura de carpetas (adaptada del estándar §6)

```
digitaliza-tu-pyme/
├─ CLAUDE.md  .cursorrules  README.md  .gitignore
├─ .github/workflows/ci.yml
├─ frontend/
│  ├─ .env.example  index.html  vite.config.ts  package.json
│  ├─ public/                      # favicon, fuentes self-hosted (0A-1)
│  ├─ e2e/                         # Playwright (*.spec.ts)
│  └─ src/
│     ├─ app/                      # main providers, router (paths, routes), http client, query client
│     ├─ features/<dominio>/       # landing, onboarding, dashboard, catalog, inventory, orders,
│     │  ├─ api/  components/      #   reports, account, storefront
│     │  ├─ composables/  pages/  lib/
│     │  └─ index.ts               # API pública del módulo
│     ├─ shared/                   # sistema de diseño y utilidades sin dominio
│     │  ├─ ui/  layouts/  composables/  lib/
│     ├─ stores/                   # Pinia (sesión, UI)
│     └─ assets/main.css           # Tailwind + @theme (tokens)
├─ backend/
│  ├─ .env.example  package.json  tsconfig.json
│  ├─ prisma/  schema.prisma  migrations/  seed.ts (demo, idempotente)
│  ├─ src/
│  │  ├─ app.ts  server.ts
│  │  ├─ config/                   # env validado con zod (no arranca con secretos débiles)
│  │  ├─ shared/                   # http (errores RFC 7807), middleware, logger, auth, audit
│  │  └─ modules/<dominio>/        # *.routes.ts  *.controller.ts  *.service.ts  *.repository.ts  *.schemas.ts (DTO zod)
│  └─ tests/                       # integración (Vitest + Supertest + PostgreSQL real)
├─ database/                       # ER fuente (dbml), diccionario de datos, scripts de respaldo (D-25)
├─ deploy/                         # manual de operación (5B-1)
├─ scripts/  demo/  qa/
└─ docs/
   ├─ STACK_TECNOLOGICO.md  PLAN_SPRINTS.md  DECISIONES.md  LINEAR_ESTRUCTURA.md
   ├─ THREAT_MODEL.md  DEMO.md  QA_MVP.md
   ├─ adr/  specs/sprint-XX/  capturas/
   ├─ design-system/  mockups/  diagramas/  entregable/  pautas/   # referencias del proyecto
   └─ ESTANDAR_DESARROLLO_SDD_IA.md
```

Las vistas placeholder actuales (`src/views/*`) se migran a `features/<dominio>/pages/` cuando se implemente cada pantalla.

---

## 6. Sistema de diseño

Fuente: `docs/design-system/digitalizatupyme_design_system.md`. **Tokens exactos**: no se usan colores, radios ni tamaños fuera de esta tabla.

### 6.1 Colores (`@theme`, `--color-*`)

| Token | Valor | Token | Valor |
|---|---|---|---|
| `primary` | `#1E3A8A` | `on-primary` | `#FFFFFF` |
| `primary-container` | `#DCE1FF` | `on-primary-container` | `#00164E` |
| `secondary` | `#10B981` | `on-secondary` | `#002113` |
| `secondary-container` | `#BEFFDB` | `on-secondary-container` | `#002113` |
| `accent` | `#DBEAFE` | `on-accent` | `#1E3A8A` |
| `surface` | `#FFFFFF` | `on-surface` | `#1F2937` |
| `surface-container-low` | `#FDFCFF` | `surface-container` | `#F3F6FC` |
| `surface-container-high` | `#EAF1FF` | `on-surface-variant` | `#4B5563` |
| `outline` | `#6D7888` | `outline-variant` | `#D9E3F6` |
| `error` | `#BA1A1A` | `on-error` | `#FFFFFF` |

Uso: `secondary` (verde) solo para la acción principal de conversión, con texto `on-secondary`. `primary` para títulos y acciones secundarias con borde. Los estados de stock y de pedido (normal, bajo, agotado, nuevo, en preparación, despachado, entregado, cancelado) se definen en 0A-1 como combinaciones de estos tokens con contraste AA. Implementado en 0A-1 (`frontend/src/assets/main.css`): el `@theme` anula las paletas, radios, sombras y familias por defecto de Tailwind, así que solo existen estos tokens. Estados de stock y pedido en `StatusChip` (todas las combinaciones ≥ 4,5:1). Tono de advertencia ámbar de los mockups: propuesta D-26.

### 6.2 Tipografía
- **Títulos:** Instrument Sans (`--font-titulo`). **Cuerpo, etiquetas y botones:** Poppins (`--font-body`). **Numérico y referencias:** Spline Sans Mono (`--font-mono`).
- Escala (tamaño / interlineado / peso): `titulo-principal` 48/56/700 (móvil 32/40), `subtitulo` 36/44/700 (móvil 26/34), `headline-md` 24/32/600, `title-lg` 20/28/600, `title-md` 18/26/600, `body-lg` 18/28, `body-md` 16/24, `body-sm` 14/20, `label-lg` 16/24/600, `label-md` 14/20/500, `label-sm` 12/16/500, `mono-sm` 13/18.

### 6.3 Espaciado, layout y forma
- **Espaciado** (base 4/8 px): `gutter-xs` 4, `gutter-sm` 8, `gutter-md` 16, `gutter-lg` 24, `gutter-xl` 32, `section-sm` 48, `section-lg` 80, `page-margin` 20 px.
- **Layout:** mobile-first a **390 px** (una columna, márgenes de 20–24 px) → contenedor **`max-w-6xl`** (hasta 12 columnas) en tablet y escritorio. Breakpoints de Tailwind (`sm` 640, `md` 768, `lg` 1024, `xl` 1280). Navegación (0D-1): barra inferior en móvil (`< md`) con Inicio, Productos, Pedidos y Mi cuenta; desde `md`, barra lateral fija con todas las secciones. En escritorio el shell ocupa el alto de la ventana y el scroll va dentro de `main`.
- **Radios:** `sm` 8, `DEFAULT`/`md` 12 (botones e inputs), `lg` 16, `xl` 24 (tarjetas), `full` 9999 (badges y pills).
- **Elevación:** contraste tonal + sombras suaves con tinte azul (`shadow-sm` / `shadow-md`); bordes de 1 px `outline-variant` en inputs y botones con borde.
- **Movimiento:** `state-change` 150 ms `ease-out`; `surface-enter` 250 ms `cubic-bezier(0.2, 0, 0, 1)`; se respeta `prefers-reduced-motion`.
- **Voz:** español chileno, tuteo, frases en sentence case y sin jerga ("e-commerce", "SaaS", "deploy").

### 6.4 Componentes base (`frontend/src/shared/ui/`, 0A-1)
Implementados en 0A-1 y exportados desde `@/shared/ui`: `AppButton`, `AppCard`, `InputField`, `AppBadge`, `StatusChip`, `KpiCard`, `BottomNav`, `SkeletonBlock`, `EmptyState`, `ErrorState` (+ `AppLogo` en 0C-2 y `SideNav` en 0D-1); utilidades `formatCLP` y `formatNumber` en `@/shared/lib/format`. Catálogo vivo en `/design-system` (solo desarrollo). Layouts en `@/shared/layouts` (0D-1): `StoreLayout` (tienda), `FocusLayout` (onboarding), `PublicLayout` (landing y 404) y `HeaderActions`; cada ruta declara `meta.layout` y `meta.title`. El Modal persistente se agrega en la primera iteración que lo necesite.

**Fuentes:** self-hosted en `frontend/public/fonts/` (woff2 latin, licencia OFL en el mismo directorio), con `font-display: swap` y precarga de Poppins e Instrument Sans.

---

## 7. Autenticación y autorización
- **Access token** JWT de vida corta (`JWT_ACCESS_EXPIRATION`, 15 min), **solo en memoria** (store de Pinia, nunca en `localStorage`).
- **Refresh token** rotatorio (`JWT_REFRESH_EXPIRATION`, 7 días) en cookie `HttpOnly; Secure; SameSite=Strict; Path=/api/v1/auth`. Se guarda hasheado en BD (sesiones revocables) y, si se reutiliza un refresh ya rotado, se revocan todas las sesiones del usuario. Mismo origen vía rewrite de Vercel (D-24).
- Contraseñas con bcrypt (≥ 12 rondas), mínimo 8 caracteres, mensajes de error genéricos, y rate limiting + bloqueo progresivo en login y registro.
- **Implementación (0C-1):** endpoints `/api/v1/auth/{register,login,refresh,logout,me}`. El refresh es un valor opaco de 32 bytes guardado como HMAC-SHA256 (`JWT_REFRESH_SECRET`), con familia de rotación y motivo de revocación (`rotacion`, `logout`, `limite`, `reuso`): solo reutilizar un token **rotado** revoca todas las sesiones. Máximo 5 sesiones activas por usuario. Bloqueo progresivo por cuenta en `usuarios` (5 fallos → 1, 5, 15 y 30 min). Contraseña de 8 a 72 bytes, distinta del correo y fuera de una lista de contraseñas comunes. `refresh` y `logout` exigen `Origin` = `APP_ORIGIN`. Middleware `requireAuth` y `requireRole` en `src/shared/auth/`.
- **Roles:** `admin_tienda` y `admin_plataforma` (D-10). `cliente_final` es un actor anónimo (D-09). Autenticado por defecto; los endpoints públicos (vitrina, registro, login, webhooks y health) quedan listados y justificados. Vitrina (3B-1): `GET /api/v1/storefront/{slug}` y `POST /api/v1/storefront/{slug}/orders`, porque el cliente final es anónimo (D-09); solo muestran tiendas visibles y productos publicados, y el pedido tiene límite por IP y campo trampa.
- **Por recurso (BOLA/IDOR):** cada ID se resuelve con `tienda_id` del usuario autenticado (`WHERE id = :id AND tienda_id = :tiendaDelUsuario`). Un recurso ajeno responde **404**.

## 8. Almacenamiento de archivos
Cloudinary (D-05). El backend firma la subida (`/api/v1/uploads/signature`, de corta vida) con carpeta por tienda. Formatos JPG, PNG y WebP, máximo 5 MB, verificados también al registrar la URL. Transformación automática a WebP y tamaños responsivos. Al borrar un producto, se borra su imagen.

## 9. Jobs y tareas
- **Alerta de stock bajo (RB-03):** se evalúa **de forma síncrona** en cada movimiento de inventario y deja una alerta en la app (D-17); además, un recálculo diario (cron de Railway) registra inicio, fin y resultado en el log.
- **Expiración de suscripciones:** job diario que pasa a `vencida` las suscripciones con `fecha_fin` pasada y devuelve la tienda al plan gratuito sin borrar productos (los que excedan el límite quedan sin publicar).

## 10. Observabilidad
- **Sentry:** errores de frontend y backend, con `release` = commit y entorno; sin datos personales en `extra`.
- **UptimeRobot:** monitores HTTP de `/health/live` (API) y de la home (Vercel) cada 5 min; meta de disponibilidad ≥ 99,5 %.
- **Google Analytics 4:** solo con consentimiento del banner de cookies. Eventos de embudo (`sign_up`, `onboarding_step`, `onboarding_complete`, `product_published`, `plan_upgrade`) para medir activación y conversión.
- **Backend:** logs JSON con pino, `x-correlation-id` en cada respuesta, `/health/live` y `/health/ready` (BD), y página de estado para `admin_plataforma` (versión, entorno, BD y último job).

## 11. Pruebas
Vitest (unitarias + integración con PostgreSQL real en CI como *service container*), Playwright E2E por rol con guardia de consola, axe (WCAG 2.1 AA) y capturas a 1920 / 1440 / 390 px. Metas del entregable: cobertura ≥ 70 % (frontend ≥ 75 %), endpoints < 500 ms promedio, carga < 3 s en 4G, Lighthouse rendimiento > 90 y bundle < 200 KB gz.

## 12. Despliegue y ambientes
- **Ambientes:** local → producción, con previews de Vercel por PR (D-19). Sin staging permanente en N2.
- **Frontend:** Vercel despliega `main` al hacer merge y crea un preview por PR. Rewrite `/api/*` hacia Railway (D-24).
- **Backend:** Railway despliega `main`, aplica `prisma migrate deploy` antes de arrancar y verifica `/health/ready`.
- **BD:** PostgreSQL de Railway con backups diarios y una **restauración probada** antes de producción (5B-1).
- Secretos solo en los paneles de Vercel y Railway. La app no arranca en producción con secretos de ejemplo o débiles.

## 13. Variables de entorno

**`frontend/.env.example`** (todas públicas: Vite las incluye en el bundle, así que **nunca** van secretos aquí)

| Variable | Uso |
|---|---|
| `VITE_API_BASE_URL` | Base de la API (`http://localhost:3000/api/v1` en local, `/api/v1` en Vercel) |
| `VITE_CLOUDINARY_CLOUD_NAME` | Nombre de la nube de Cloudinary |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | Preset de subida **firmado** |
| `VITE_SENTRY_DSN` | DSN público de Sentry (vacío = desactivado) |
| `VITE_GA_MEASUREMENT_ID` | ID de GA4 (vacío = desactivado) |

**`backend/.env.example`**

| Variable | Uso |
|---|---|
| `NODE_ENV` | `development` / `test` / `production` |
| `PORT` | Puerto HTTP (3000) |
| `DATABASE_URL` | Cadena de PostgreSQL |
| `JWT_SECRET` / `JWT_REFRESH_SECRET` | Secretos distintos de ≥ 32 bytes aleatorios |
| `JWT_ACCESS_EXPIRATION` / `JWT_REFRESH_EXPIRATION` | `15m` / `7d` |
| `BCRYPT_ROUNDS` | ≥ 12 |
| `WEBPAY_COMMERCE_CODE` / `WEBPAY_API_KEY` / `WEBPAY_ENV` | Credenciales de Transbank; vacías = las públicas de integración. `WEBPAY_ENV=integration` (4B-1) |
| `API_PUBLIC_URL` | URL pública por la que el navegador llega a la API (retorno de WebPay); vacía = `APP_ORIGIN` (4B-1) |
| `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_WEBHOOK_SECRET` | Token de prueba (`TEST-…`; vacío = pasarela de demostración, 4C-1) y secreto de firma del webhook (vacío = el webhook no procesa avisos) |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Firma de subidas |
| `SENTRY_DSN` | DSN del backend (vacío = desactivado) |
| `SMTP_HOST` | Solo en desarrollo: el correo va al log, nunca a un SMTP real |
| `CORS_ORIGIN` | Origen permitido en local (`http://localhost:5173`); en producción no se usa (mismo origen) |

## 14. Glosario (vocabulario de dominio)

| UI (es-CL) | Código (en) | Tabla del ER |
|---|---|---|
| Tienda / negocio | `Store` | `tiendas` |
| Emprendedor/a | `User` (rol `admin_tienda`) | `usuarios` |
| Producto | `Product` | `productos` |
| Categoría | `Category` | `categorias` |
| Inventario / stock | `Inventory` | `inventarios` |
| Movimiento de stock | `InventoryMovement` | `movimientos_inventario` |
| **Pedido** | `Order` | `ventas` |
| Detalle del pedido | `OrderItem` | `detalle_ventas` |
| Pago | `Payment` | `pagos` |
| Plan / suscripción | `Plan` / `Subscription` | `planes` / `suscripciones` |
| Ticket de soporte | `SupportTicket` | `tickets_soporte` |
| Encuesta NPS | `NpsSurvey` | `encuestas_nps` |
| Vitrina | `Storefront` | (vista pública de `tiendas` + `productos`) |

Estados del pedido: `nuevo`, `en_preparacion`, `despachado`, `entregado`, `cancelado` (UI: Nuevo, En preparación, Despachado, Entregado, Cancelado). El stock se descuenta al pasar a `despachado` (D-21).
