# DigitalizaTuPyme

Plataforma web para que microemprendedores chilenos creen su tienda en línea en 30 minutos, sin conocimientos técnicos: catálogo, inventario, pedidos, reportes de ventas y una vitrina para compartir por WhatsApp. Modelo freemium: plan gratuito y Plan Emprendedor de $9.990 CLP/mes.

Proyecto de Especialidad Profesional (PEP801) — AIEP. Equipo: Pedro San Martín (líder técnico), Rómulo Alcaíno y Rodrigo Lara. La implementación completa (frontend, backend, base de datos, CI y despliegue) la realiza Pedro San Martín con IA, siguiendo `docs/ESTANDAR_DESARROLLO_SDD_IA.md`.

> **Estado:** MVP completo y con QA integrado (5A-1); demo lista para publicar en Railway y Vercel (5B-1, [`deploy/README.md`](deploy/README.md)). Plan y estado en [`docs/PLAN_SPRINTS.md`](docs/PLAN_SPRINTS.md).

## Estructura del monorepo

| Carpeta | Contenido |
|---|---|
| `frontend/` | SPA Vue 3 + Vite + TypeScript + Tailwind CSS v4 + Vue Router + Pinia |
| `backend/` | API REST Node.js + Express + TypeScript + Prisma 7 sobre PostgreSQL 17 |
| `database/` | ER fuente, diccionario de datos y scripts de respaldo (D-25) |
| `docs/` | Stack, plan, decisiones, ADR, specs, threat model, design system, mockups y entregables |
| `.github/workflows/` | CI en cada pull request |

Documentos clave: [`STACK_TECNOLOGICO.md`](docs/STACK_TECNOLOGICO.md) · [`QA_MVP.md`](docs/QA_MVP.md) (calidad medida del MVP) · [`DECISIONES.md`](docs/DECISIONES.md) · [`PLAN_SPRINTS.md`](docs/PLAN_SPRINTS.md) · [`LINEAR_ESTRUCTURA.md`](docs/LINEAR_ESTRUCTURA.md) · [`THREAT_MODEL.md`](docs/THREAT_MODEL.md) · [`adr/`](docs/adr/) · reglas en [`.cursorrules`](.cursorrules).

## Cómo levantarlo en local

Requisitos: Node.js 24 LTS (`.nvmrc`, D-16) y Docker Desktop (PostgreSQL 17 del backend).

**Frontend**
```bash
cd frontend
cp .env.example .env.local      # ajustar VITE_API_BASE_URL si hace falta
npm ci
npm run dev                     # http://localhost:5173 · /api va por proxy a la API en :3000 · catálogo en /design-system
npm run lint                    # ESLint + verificación de tokens (0 colores sueltos)
npm run typecheck
npm run test                    # Vitest
npx playwright install chromium # una vez
npm run test:e2e                # Playwright + axe contra la API real: migra digitalizatupyme_test, crea los usuarios
                                # de prueba y levanta el backend (:3199) y el frontend (:5199); requiere la BD de Docker
npm run coverage                # Vitest con cobertura (umbral ≥ 75 % de líneas)
npm run lighthouse              # build + Lighthouse móvil de la landing, el login y la vitrina demo (metas: rendimiento
                                # > 90, accesibilidad > 95); levanta su API en :3299 contra digitalizatupyme_test;
                                # informes en docs/capturas/5A-1/; usa el Chromium de Playwright
npm run bundle:size             # build + peso de la carga inicial (JS + CSS gzip, meta < 200 KB)
```

**Backend**
```bash
docker compose up -d db         # PostgreSQL 17 en localhost:5433 (BD digitalizatupyme y digitalizatupyme_test)
cd backend
cp .env.example .env            # completar secretos locales; nunca versionar .env
npm ci                          # también genera el cliente de Prisma
npm run db:deploy               # aplica las migraciones (el ER completo + los 2 planes)
npm run db:seed                 # carga o restablece la demo "Panadería Doña Rosa" (docs/DEMO.md)
npm run dev                     # http://localhost:3000 · /health/live · /health/ready · Swagger en /api/v1/docs/
npm run lint
npm run typecheck
npm test                        # unitarias + integración (borra y migra digitalizatupyme_test)
npm run coverage                # lo mismo, con cobertura (umbral ≥ 70 % de líneas)
npm run load:pilot              # carga "20× piloto": 20 tiendas a la vez contra una API propia en :3399 (BD de prueba)
npm run db:seed:piloto          # 20 tiendas de ejemplo @piloto.example, repetible (docs/KPIS_PILOTO.md)
npm run kpis -- --piloto        # activación, conversión freemium y NPS (sin --piloto: todas las tiendas, sin la demo)
npm run build && npm start      # build de producción en dist/
```
Autenticación (0C-1): `POST /api/v1/auth/register`, `login`, `refresh`, `logout` y `GET /api/v1/auth/me`; ver Swagger.
Tienda y onboarding (1B-1, rol `admin_tienda`): `POST /api/v1/stores` (paso 1, plan gratuito), `GET /api/v1/stores/me`, `PATCH /api/v1/stores/me/onboarding/{1-4}` (guardado parcial con `complete: false`), `GET /api/v1/stores/slug-availability?slug=` y `POST /api/v1/products` (alta mínima con inventario y límite del plan).

Catálogo (2A-1, rol `admin_tienda`, siempre en la tienda propia): `GET /api/v1/products` (`?pagina=`, `buscar=`, `filtro=todos|disponible|stock_bajo|agotado|mas_vendidos`, `categoria=<id>|sin`; 20 por página, con el uso del plan), `GET|PATCH|DELETE /api/v1/products/{id}` (con ventas no se elimina: 409), `GET|POST /api/v1/categories`, `PATCH|DELETE /api/v1/categories/{id}` y `POST /api/v1/uploads/signature` (firma para subir fotos directo a Cloudinary). Las fotos necesitan `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` en `backend/.env` (las tres o ninguna); sin ellas la API funciona y la firma responde 503.

Pantalla del catálogo (2A-2): `/productos` (lista con búsqueda, filtros y página en la URL), `/productos/nuevo` y `/productos/{id}` (formulario con foto y categorías).

Inventario (2B-1, rol `admin_tienda`): `GET /api/v1/inventory` (`?estado=todos|disponible|stock_bajo|agotado`, `buscar=`, `pagina=`; primero lo urgente, con contadores de la tienda), `GET /api/v1/inventory/alerts` (campana), `POST /api/v1/inventory/{productId}/restock` (reponer, motivo opcional), `POST /api/v1/inventory/{productId}/adjust` (corregir al valor real, motivo obligatorio), `PATCH /api/v1/inventory/{productId}` (stock mínimo), `GET /api/v1/inventory/{productId}/movements` (últimos 20) y `GET /api/v1/inventory/export` (CSV para Excel: `;`, UTF-8 con BOM).

Pantalla de inventario (2B-2): `/inventario` (aviso, contadores, filtro, búsqueda y página en la URL; diálogo por producto con Reponer, Corregir stock, Historial y stock mínimo; "Configurar alertas" y "Exportar inventario") y la campana de alertas de stock en el encabezado de la tienda.

Dashboard (2C-1, rol `admin_tienda`): `GET /api/v1/dashboard` (ventas de hoy contra ayer a la misma hora, pedidos pendientes, uso del plan, alertas de stock, ventas de los últimos 7 días y los 5 pedidos más nuevos, en la hora de Chile) y la pantalla de Inicio `/dashboard` (indicadores, accesos rápidos, gráfico de la semana con tabla accesible y últimos pedidos).

Pedidos (3A-1, rol `admin_tienda`): `GET /api/v1/orders` (`?estado=todos|nuevo|en_preparacion|despachado|entregado|cancelado`, `buscar=` por código o cliente, `pagina=`; con los contadores por estado y los entregados hoy), `GET /api/v1/orders/{id}` (detalle con las transiciones posibles), `PATCH /api/v1/orders/{id}/status` (aceptar, despachar con descuento de stock según D-21, entregar o cancelar con motivo opcional) y `POST /api/v1/orders` (pedido manual por WhatsApp o tienda física, con código correlativo).
Pantalla de pedidos (3A-2): `/pedidos` (contadores por estado, filtros y búsqueda en la URL, tabla en escritorio y tarjetas en móvil, botón del siguiente paso con confirmación al despachar y cancelar, y detalle en un diálogo con `?pedido=` y contacto por WhatsApp) y `/pedidos/nuevo` (pedido manual con buscador de productos, cantidades y total en vivo).
Vitrina pública (3B-1, **sin sesión**, D-09): `GET /api/v1/storefront/{slug}` (tienda visible, categorías y productos publicados con su disponibilidad, sin stock exacto) y `POST /api/v1/storefront/{slug}/orders` (pedido web: nombre y celular obligatorios, parte como Nuevo con canal `web`; 10 por hora por IP y campo trampa `website`).
Pantalla de la vitrina (3B-2, **sin sesión**): `/t/<slug>` muestra la tienda con su color, filtros por categoría y productos (los agotados no se pueden agregar). El cliente arma su pedido en una barra fija "Ver pedido" (guardado en el navegador por 7 días), lo envía con nombre y celular y recibe el código con un botón para avisar a la tienda por WhatsApp. En el Inicio, la tarjeta "Tu vitrina" permite ver, copiar y compartir el enlace.
API de reportes (3C-1): `GET /api/v1/reports/sales` (ventas no canceladas en hora de Chile: total, pedidos, ticket promedio, serie por día, semana o mes y los 5 más vendidos; con el Plan Emprendedor, además períodos de hasta 1 año, comparación con el período anterior y canales) y `GET /api/v1/reports/sales.csv` (CSV para Excel, solo Plan Emprendedor, auditado). La demo está en el Plan Emprendedor.
Pantalla de reportes (3C-2): `/reportes` con el período en la URL (7 días, 30 días, este mes, mes anterior o personalizado), indicadores, gráfico por día, semana o mes, los 5 más vendidos y ventas por canal; descarga en CSV, impresión o PDF y resumen por WhatsApp. En el plan gratuito lo avanzado aparece con candado y el aviso del Plan Emprendedor.
Planes y suscripciones (4A-1): `GET /api/v1/plans` (pública) y `GET /api/v1/subscriptions/me`; "Mi plan" en `/cuenta` y la campana "Avisos" con el plan por vencer o vencido. Mientras no hay pagos, el equipo activa el Plan Emprendedor con `npm run plan:activate -- <slug> <meses>` (en `backend`), y `npm run job:subscriptions` vence los planes con término pasado (cada corrida queda en `ejecuciones_job`).
Pago de la suscripción (4B-1): en "Mi plan" se contrata o renueva el Plan Emprendedor por 1, 3, 6 o 12 meses con WebPay Plus, en el ambiente de integración de Transbank (no se cobra dinero real). Tarjeta de prueba: VISA `4051 8856 0044 6623`, vencimiento `12/30`, CVV `123`; en la autenticación del banco, RUT `11.111.111-1` y clave `123`. `npm run job:payments` (en `backend`) concilia con Transbank los pagos pendientes de más de 10 minutos. Para pruebas (`NODE_ENV=test`) la API usa una pasarela simulada.
Pago con Mercado Pago (4C-1): "Pagar con Mercado Pago" en "Mi plan". Sin `MERCADOPAGO_ACCESS_TOKEN` la app usa una **pasarela de demostración** propia ("Pagar", "Rechazar el pago" o "Volver sin pagar"); con un token de prueba `TEST-…` usa el sandbox real de Checkout Pro. El webhook firmado (`POST /api/v1/payments/mercadopago/webhook`, `MERCADOPAGO_WEBHOOK_SECRET`) y `npm run job:payments` también cierran los pagos de Mercado Pago.
Onboarding (1B-2) en `/onboarding`: 4 pasos (datos del negocio, colores, primer producto y formas de pago) con "Guardar y continuar después"; sin tienda, las pantallas privadas llevan ahí, y al terminar el dashboard muestra el enlace de la vitrina para copiar o compartir por WhatsApp. Los eventos de analítica (`src/app/analytics.ts`) solo se envían a GA4 si está `VITE_GA_MEASUREMENT_ID` y la persona acepta el banner de cookies (5B-1).
Sesión en el frontend (0C-2): `/login`; las pantallas privadas exigen sesión. Layouts (0D-1): shell de tienda con barra inferior en móvil y barra lateral desde 768 px, Mi cuenta en `/cuenta` y 404 propia. Landing y registro (1A-1) en `/`, con `/terminos` y `/privacidad` en textos de demostración con aviso visible (D-27); contacto y redes del footer en `VITE_CONTACT_EMAIL`, `VITE_SUPPORT_WHATSAPP`, `VITE_INSTAGRAM_URL` y `VITE_FACEBOOK_URL` (`frontend/.env.example`). El access token vive solo en memoria y el refresh en una cookie `HttpOnly`, por eso en local se entra siempre por `http://localhost:5173` (el proxy de Vite pone frontend y API en el mismo origen).
Para cambiar el esquema: editar `prisma/schema.prisma` y correr `npm run db:migrate` (crea una migración nueva). Datos demo (0E-1): cuenta `maria@donarosa.example` y la cuenta de soporte `soporte@digitalizatupyme.example` (4D-1, bandeja en `/admin/soporte`), guion de presentación y cómo restablecerla en [docs/DEMO.md](docs/DEMO.md).

## Calidad

- **CI** (`.github/workflows/ci.yml`) en cada pull request: frontend (lint, typecheck, tests, build, `npm audit` y E2E con Playwright contra PostgreSQL 17 y el backend) y backend (lint, typecheck, `migrate deploy`, tests con PostgreSQL 17, build y `npm audit`).
- **Pruebas:** Vitest (unitarias e integración con PostgreSQL real) y Playwright (E2E, accesibilidad con axe, capturas a 1920 / 1440 / 390 px).
- **Flujo:** ver `.cursorrules` §0 — spec aprobada → rama por iteración → verificación en vivo con Playwright → revisión manual → PR con CI en verde → merge humano (Squash and merge). Nunca push directo a `main`.

## Producción

- **Frontend:** Vercel (despliegue de `main` y previews por PR; rewrite `/api/*` hacia la API).
- **Backend + BD:** Railway (API Node, PostgreSQL 17 y dos jobs programados; config en `backend/railway*.json`).
- **Observabilidad (opcional):** Sentry (errores, solo con DSN), UptimeRobot (disponibilidad, meta ≥ 99,5 %), Google Analytics 4 (solo con consentimiento).
- **Pagos:** WebPay (Transbank, ambiente de integración) y Mercado Pago (pasarela de demostración o sandbox). El MVP no mueve dinero real (D-03).
- **Respaldos:** `database/backup.sh` y `restore.sh`, probados con restauración (`database/README.md`).
- **Manual paso a paso:** [`deploy/README.md`](deploy/README.md). KPIs medidos sobre 20 tiendas de ejemplo: [`docs/KPIS_PILOTO.md`](docs/KPIS_PILOTO.md).
