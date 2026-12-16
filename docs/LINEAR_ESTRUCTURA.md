# Estructura de tarjetas — DigitalizaTuPyme (GitHub Issues)

Según D-02 se usan **GitHub Issues + GitHub Projects** en lugar de Linear; el archivo mantiene el nombre del estándar.
- **Milestones** = sprints: `Sprint 0 — Base técnica`, `Sprint 1 — Landing y onboarding`, `Sprint 2 — Catálogo, inventario y dashboard`, `Sprint 3 — Pedidos, vitrina y reportes`, `Sprint 4 — Suscripciones, pagos y soporte`, `Sprint 5 — QA, despliegue y piloto`.
- **Labels:** `Feature`, `Improvement`, `Bug` (+ `frontend` / `backend` opcionales).
- **Tablero de Projects:** Backlog → Por hacer → En progreso → En revisión → Hecho. El PR cierra la issue con `Closes #N`.
- **Rama:** `<usuario>/<id>-<slug>` (D-01), p. ej. `pedro/0a-1-sistema-diseno-frontend`; el PR enlaza la issue con `Closes #N`. Cada tarjeta se pega tal cual: título, label y milestone en los campos, y el resto en el cuerpo.

Todas las tarjetas comparten este criterio final, que no se repite abajo:
> - Calidad: typecheck, lint, build, tests y CI en verde; E2E del flujo; consola limpia; revisión visual a 1920, 1440 y 390 px; axe sin violaciones graves; spec y PLAN al día.

---

## Sprint 0 — Base técnica

### [0A-1] Sistema de diseño frontend
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Construir el sistema de diseño en `frontend/src/shared/` con los tokens del design system y los componentes base.
**Alcance**
- Completar `@theme` (tokens `on-*`, radios, sombras, motion, `--font-mono`) y cargar las fuentes Instrument Sans, Poppins y Spline Sans Mono.
- Componentes: Button, Card, InputField, Badge, StatusChip, KpiCard, BottomNav (+ Skeleton, EmptyState, ErrorState).
- Migrar `lucide-vue-next` → `@lucide/vue` (D-12); fuentes self-hosted en `public/fonts/`.
- Página `/design-system` (solo en desarrollo) con todas las variantes y estados.
- ESLint + `eslint-plugin-vue`, Vitest + `@vue/test-utils` y scripts `lint`, `typecheck` y `test`.
**Criterios de aceptación**
- Cada componente usa solo tokens (0 colores sueltos, verificado con búsqueda en el código).
- `/design-system` muestra todas las variantes, incluidos los estados deshabilitado, foco, error y cargando.
- Tests unitarios de props, eventos y accesibilidad básica de cada componente.
- Contraste AA verificado con axe en `/design-system`.

### [0B-1] Inicializar backend con Prisma y migración del ER
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Crear la API Express + TypeScript con Prisma y la migración inicial del ER completo.
**Alcance**
- `backend/` con Express 5, TypeScript strict, `tsx`, ESLint, Vitest + Supertest; config validada con zod.
- `schema.prisma` con las 13 tablas del ER (modelos en inglés con `@@map`, D-20), índices (slug único, `tienda_id`, estado) y migración `init`.
- Middleware: correlation ID, pino, helmet, CORS en local, rate limit base, errores RFC 7807 y 404.
- `/health/live`, `/health/ready`; OpenAPI base con Swagger UI solo en desarrollo.
- Plan gratuito y Plan Emprendedor como datos semilla obligatorios (no demo).
**Criterios de aceptación**
- `prisma migrate deploy` crea el esquema completo en una BD vacía.
- `/health/ready` responde 503 si la BD no está disponible.
- Un error no controlado responde `application/problem+json` sin stack trace y queda en el log con correlation ID.
- La app no arranca con `NODE_ENV=production` y `JWT_SECRET` de ejemplo o corto.
- Job `backend` de la CI en verde con PostgreSQL como service container.

### [0C-1] Autenticación backend (JWT + refresh rotatorio)
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Registro, login, refresh, logout y `me`, con sesiones revocables.
**Alcance**
- `POST /auth/register` (correo, contraseña, consentimiento RB-08), `POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`.
- bcrypt ≥ 12 rondas; access 15 min; refresh rotatorio en cookie `HttpOnly; Secure; SameSite=Strict`, hasheado en BD y con detección de reutilización.
- Rate limiting y bloqueo progresivo; mensajes genéricos; middleware `requireAuth` y `requireRole`.
- Auditoría de login fallido, bloqueo y revocación.
**Criterios de aceptación**
- Registro sin consentimiento → 422; correo duplicado → 409 con mensaje genérico.
- Reutilizar un refresh ya rotado revoca todas las sesiones del usuario.
- La respuesta nunca incluye `password_hash`; los logs no incluyen contraseñas ni tokens.
- Tests de integración con casos negativos (401, 422, 429).

### [0C-2] Sesión en el frontend
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Cliente HTTP, store de sesión en memoria, TanStack Query y guardias de ruta.
**Alcance**
- `src/app/http` (Bearer, refresh único tras 401, errores RFC 7807 tipados); `@tanstack/vue-query` (D-15).
- Store `session` (Pinia) solo en memoria; restauración con `/auth/refresh` al recargar.
- Rutas centralizadas (`paths`, `routes`) con `meta.requiresAuth` y `meta.roles`; vista de login.
**Criterios de aceptación**
- Recargar la página mantiene la sesión sin guardar nada en `localStorage` ni `sessionStorage`.
- Una ruta privada sin sesión redirige a `/login?redirect=…` y vuelve tras ingresar.
- E2E: login correcto, login incorrecto (mensaje genérico) y logout.

### [0D-1] Layouts y shell de tienda
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Shell de la tienda (header con nombre de tienda y notificaciones, bottom nav en móvil y navegación en escritorio), shell público y 404.
**Alcance**
- `AppShell` con BottomNav (Inicio, Productos, Pedidos, Mi cuenta) en < `md` y barra lateral o superior en escritorio.
- Shell público para landing y vitrina; página 404.
- Las 7 vistas placeholder pasan a usar su shell.
**Criterios de aceptación**
- Sin scroll horizontal a 390 px; en escritorio el shell ocupa el alto sin scroll general.
- El ítem activo de la navegación se marca con `aria-current="page"`.
- La navegación funciona con teclado y tiene foco visible.

### [0E-1] Seed demo "Panadería Doña Rosa"
**Label:** Feature · **Milestone:** Sprint 0 — Base técnica
Script idempotente de datos demo y `docs/DEMO.md`.
**Alcance**
- Usuaria María (admin_tienda), tienda "Panadería Doña Rosa", 6 productos con stock y mínimos de los mockups, 6 pedidos #001–#006 con sus estados y 8 semanas de ventas diarias entre $32.000 y $50.000 (D-04).
- Solo corre en desarrollo o con `DEMO_MODE=true`.
- `docs/DEMO.md` con cuentas demo (sin contraseñas reales) y cómo restablecer.
**Criterios de aceptación**
- Ejecutar el seed dos veces no duplica datos.
- El seed se niega a correr con `NODE_ENV=production` sin `DEMO_MODE=true`.

---

## Sprint 1 — Landing y onboarding

### [1A-1] Landing y registro
**Label:** Feature · **Milestone:** Sprint 1 — Landing y onboarding
Implementar la pantalla 1 (`digitalizatupyme_landing_page.html`) con registro funcional.
**Alcance**
- Hero, beneficios, testimonio, formulario de registro (correo, contraseña y casilla de consentimiento RB-08, D-23), footer con Términos, Privacidad, Contacto y soporte por WhatsApp.
- Páginas `/terminos` y `/privacidad` con el texto que entregue Rodrigo.
- Tras registrarse → `/onboarding`.
**Criterios de aceptación**
- El botón "Registrarme gratis" queda deshabilitado mientras no se acepte el consentimiento, y el servidor lo exige igual.
- Errores de validación legibles en español y asociados al campo (`aria-describedby`).
- Lighthouse rendimiento > 90 y accesibilidad > 95 en la landing (móvil).

### [1B-1] API de tienda y onboarding
**Label:** Feature · **Milestone:** Sprint 1 — Landing y onboarding
Crear la tienda con slug único, guardado parcial del onboarding y plan gratuito por defecto.
**Alcance**
- `POST /stores`, `GET /stores/me`, `PATCH /stores/me/onboarding/:step`, `GET /stores/slug-availability`.
- Slug generado y validado (D-06, RB-06); suscripción al plan gratuito al crear.
- `estado_onboarding` por paso (RB-05).
**Criterios de aceptación**
- Dos tiendas con el mismo nombre obtienen slugs distintos (sufijo); un slug reservado → 422.
- Un usuario solo puede leer o editar su propia tienda (test BOLA → 404).

### [1B-2] Onboarding de 4 pasos
**Label:** Feature · **Milestone:** Sprint 1 — Landing y onboarding
Implementar la pantalla 2 y los pasos (2) logo y colores, (3) primer producto y (4) método de pago (D-22).
**Alcance**
- Indicador "Paso N de 4", "Continuar" y "Guardar y continuar después".
- Teléfono con prefijo +56 validado; rubros del mockup.
- Al terminar → dashboard con el enlace de la vitrina para compartir.
**Criterios de aceptación**
- Salir en el paso 2 y volver a entrar retoma el paso 2 con los datos guardados.
- La tienda queda "activada" solo con los 4 pasos completos y al menos 1 producto publicado (D-22).
- Eventos GA4 `onboarding_step` y `onboarding_complete` (solo con consentimiento).

---

## Sprint 2 — Catálogo, inventario y dashboard

### [2A-1] Catálogo de productos
**Label:** Feature · **Milestone:** Sprint 2 — Catálogo, inventario y dashboard
Implementar la pantalla 4 con CRUD de productos.
**Alcance**
- Listado paginado con búsqueda y filtros en la URL (Todos, Disponible, Stock bajo, Agotado, Más vendidos).
- Crear y editar (nombre, descripción, precio CLP, categoría, SKU, imagen, publicado); eliminar con confirmación.
- Subida de imagen firmada a Cloudinary (D-05); categorías por tienda.
- Indicador "N de 100 productos usados" y bloqueo al llegar al límite (RB-01) con CTA "Mejorar plan".
**Criterios de aceptación**
- Crear el producto 101 en el plan gratuito → 409 con mensaje y sugerencia de upgrade.
- Precio negativo o con decimales → 422 (RB-07).
- Imagen > 5 MB o de tipo no permitido → rechazo legible.
- Los 4 estados visibles (cargando, vacío con "Agregar producto", error con reintento y datos).

### [2B-1] Gestión de inventario
**Label:** Feature · **Milestone:** Sprint 2 — Catálogo, inventario y dashboard
Implementar la pantalla 5 con stock, movimientos y alertas.
**Alcance**
- KPIs (en stock, stock bajo, agotados) calculados; filtro por estado en la URL; tabla en escritorio y tarjetas en móvil.
- Editar stock y mínimo; "Reponer" registra un movimiento de entrada con motivo.
- Banner y campana de stock bajo (RB-03, D-17); exportar CSV (D-14).
**Criterios de aceptación**
- Con stock 3 y mínimo 5 el producto aparece como "Stock bajo"; con 0, como "Agotado".
- Cada ajuste de stock genera un `movimientos_inventario` auditado.
- El CSV exportado abre en Excel con tildes correctas (UTF-8 con BOM).

### [2C-1] Dashboard principal
**Label:** Feature · **Milestone:** Sprint 2 — Catálogo, inventario y dashboard
Implementar la pantalla 3.
**Alcance**
- Saludo, ventas de hoy y variación vs. ayer, pedidos pendientes, uso del plan, alertas de stock.
- Accesos rápidos (Agregar producto, Ver pedidos, Compartir catálogo por WhatsApp, Ver reportes).
- Gráfico de ventas de la semana (componente propio, D-13) y últimos 3 pedidos.
**Criterios de aceptación**
- Las cifras coinciden con los datos de la BD (verificado contra el seed).
- "Compartir catálogo" abre WhatsApp con el enlace de la vitrina.
- En escritorio la vista no tiene scroll general.

---

## Sprint 3 — Pedidos, vitrina y reportes

### [3A-1] Gestión de pedidos
**Label:** Feature · **Milestone:** Sprint 3 — Pedidos, vitrina y reportes
Implementar la pantalla 6.
**Alcance**
- KPIs por estado, filtros en la URL, tabla y tarjetas, detalle del pedido.
- Acciones Aceptar → Marcar despachado → Marcar entregado; Cancelar desde Nuevo o En preparación (RB-04).
- El stock se descuenta al marcar despachado, revalidando en una transacción (D-21).
- "Nuevo pedido" manual (canal tienda física o WhatsApp).
**Criterios de aceptación**
- Una transición inválida (p. ej. entregado → nuevo) → 409.
- Marcar despachado descuenta el stock con un movimiento `salida` auditado; sin stock suficiente → 409 y el pedido sigue en preparación.
- Cancelar un pedido Nuevo o En preparación no genera movimientos de stock; cancelar uno Despachado → 409.
- Un pedido de otra tienda → 404.

### [3B-1] Vitrina pública y pedido web
**Label:** Feature · **Milestone:** Sprint 3 — Pedidos, vitrina y reportes
Vitrina `/t/:slug` sin cuenta y creación de pedidos (D-09).
**Alcance**
- Catálogo publicado de la tienda con colores y logo; carrito simple; formulario (nombre, teléfono y correo opcional) con aviso de privacidad.
- `POST /storefront/:slug/orders` anónimo con rate limiting; crea el pedido con canal `web`.
**Criterios de aceptación**
- Solo se muestran productos publicados de tiendas activas; los no publicados → 404.
- No se puede pedir más que el stock disponible al momento del pedido (409; validación sin reserva, D-21).
- La vitrina carga en < 3 s en 4G simulado.

### [3C-1] Reportes de ventas
**Label:** Feature · **Milestone:** Sprint 3 — Pedidos, vitrina y reportes
Implementar la pantalla 7 según D-08 y D-14.
**Alcance**
- Últimos 7 días: ventas totales y variación, pedidos completados, ticket promedio, producto más vendido, gráfico semanal y ranking.
- Plan Emprendedor: rango libre, ventas por canal y exportación (CSV + impresión a PDF).
**Criterios de aceptación**
- Los totales coinciden con una consulta SQL de control sobre el seed.
- Las funciones avanzadas en el plan gratuito muestran el CTA de upgrade, y la API responde 403.
- Consulta de reportes < 500 ms con datos de carga.

---

## Sprint 4 — Suscripciones, pagos y soporte

### [4A-1] Planes y suscripciones freemium
**Label:** Feature · **Milestone:** Sprint 4 — Suscripciones, pagos y soporte
**Alcance**
- `GET /plans`, `GET /subscriptions/me`; límites por plan aplicados en el servidor (RB-01, D-08).
- Job diario de vencimiento con registro de ejecución.
**Criterios de aceptación**
- Al vencer el plan pagado, la tienda vuelve al gratuito sin perder productos (los que exceden el límite quedan sin publicar).
- Cambio de plan auditado.

### [4B-1] Pago de suscripción con WebPay (integración)
**Label:** Feature · **Milestone:** Sprint 4 — Suscripciones, pagos y soporte
**Alcance**
- Crear la transacción WebPay Plus, retorno, confirmación (`commit`) y registro en `pagos` con conciliación (D-11).
**Criterios de aceptación**
- Pago aprobado con tarjeta de prueba → suscripción activa; rechazado → sin cambios y mensaje claro.
- Confirmar dos veces el mismo token no duplica el pago (idempotencia).

### [4C-1] Pago de suscripción con Mercado Pago (sandbox)
**Label:** Feature · **Milestone:** Sprint 4 — Suscripciones, pagos y soporte
**Alcance**
- Preferencia de Checkout Pro, webhook con firma verificada e idempotente y conciliación.
**Criterios de aceptación**
- Webhook con firma inválida → 401 y registro; el webhook repetido no duplica el pago.
- Estado del pago visible en Mi cuenta.

### [4D-1] Mi cuenta, soporte y NPS
**Label:** Feature · **Milestone:** Sprint 4 — Suscripciones, pagos y soporte
**Alcance**
- `/cuenta` (D-18): datos de la tienda y slug, plan, soporte, privacidad (descargar y eliminar mis datos) y cerrar sesión.
- Tickets de soporte (crear y ver los propios) y bandeja de `admin_plataforma` (D-10).
- Encuesta NPS (0–10 + comentario) con cálculo para el equipo.
**Criterios de aceptación**
- `admin_tienda` no ve tickets de otras tiendas; `admin_plataforma` no ve pedidos de las tiendas.
- Eliminar la cuenta anonimiza los datos personales y queda auditado.

---

## Sprint 5 — QA, despliegue y piloto

### [5A-1] QA integral
**Label:** Improvement · **Milestone:** Sprint 5 — QA, despliegue y piloto
**Alcance**
- Test de acceso cruzado sobre todos los endpoints por rol; cabeceras, XSS, límites, secretos en logs; axe completo; rendimiento con datos 20× el piloto (p95 < 2 s); reinicio sin pérdida.
- `docs/QA_MVP.md` con la evidencia de cada criterio y KPI técnico.
**Criterios de aceptación**
- 0 hallazgos altos o críticos abiertos; cobertura ≥ 70 %; Lighthouse > 90; bundle < 200 KB gz.

### [5B-1] Despliegue y observabilidad
**Label:** Feature · **Milestone:** Sprint 5 — QA, despliegue y piloto
**Alcance**
- Vercel (rewrite `/api`, D-24) + Railway (API, PostgreSQL, `migrate deploy`, cron); secretos generados en el destino.
- Sentry (frontend y backend), UptimeRobot, GA4 con banner de consentimiento.
- Backups diarios y **restauración probada**; `deploy/README.md` con despliegue, vuelta atrás y respaldo.
**Criterios de aceptación**
- Smoke test post-despliegue: health, TLS, cabeceras, login y sin endpoints de desarrollo (Swagger) expuestos.
- Una restauración de backup en una BD vacía funciona y queda documentada.

### [5C-1] Carga del piloto y demo
**Label:** Improvement · **Milestone:** Sprint 5 — QA, despliegue y piloto
**Alcance**
- Demo pública con cuentas compartibles (accesos fuera del repo); scripts de restablecer demo y de versión limpia.
- Onboarding acompañado (Concierge) de los primeros emprendedores y medición inicial de activación y NPS.
**Criterios de aceptación**
- Dashboard de KPIs (activación, conversión, NPS y disponibilidad) con datos reales del piloto.
