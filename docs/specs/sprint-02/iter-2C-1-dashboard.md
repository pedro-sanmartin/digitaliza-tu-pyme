# Sprint 02 · Iteración 2C-1 — Dashboard principal (P3)
**Estado:** ✅ Spec aprobada (2026-12-18, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #28 · **Rama:** `pedro/2c-1-dashboard`, creada desde `main` después del merge de 2B-2 (PR #27)
**Referencias:** RB-01, RB-03, RB-07 · mockup P3 (`dashboard_principal.html`) · specs 1B-2 (tarjetas del onboarding), 2A-1 (plan), 2B-1 (alertas) y 0E-1 (pedidos del seed) · `.cursorrules` §4 y §5
---

## Objetivo
Que el emprendedor vea **en cinco segundos cómo va su negocio hoy**: cuánto vendió, qué pedidos tiene pendientes, si algo se está agotando y cómo vienen sus ventas de la semana. Desde ahí llega en un toque a lo que más usa.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero ver mis ventas de hoy comparadas con ayer.
- **Como emprendedor/a**, quiero saber cuántos pedidos tengo que despachar y cuáles son los últimos.
- **Como emprendedor/a**, quiero llegar rápido a agregar un producto, ver pedidos, compartir mi catálogo o ver reportes.

## Alcance
La spec cubre backend y frontend en una sola iteración (decisión 1).

**Backend.** Módulo nuevo `dashboard`, por capas. Solo lee datos: no tiene migración ni auditoría.

1. **`GET /api/v1/dashboard`.** Exige sesión y rol `admin_tienda`, y responde con los datos de la tienda del usuario. Sin tienda responde 409. Las fechas se calculan en la hora de Chile (`America/Santiago`). Los pedidos **cancelados no cuentan** como venta.
   - **`sales`**: `todayClp` (desde la medianoche hasta ahora), `comparisonClp` (ayer, desde la medianoche hasta la misma hora; decisión 2) y `changePercent` (entero redondeado, o `null` si ayer a esa hora no hubo ventas).
   - **`pendingOrders`**: pedidos en estado `nuevo` o `en_preparacion` (decisión 3).
   - **`products`**: `used`, `limit` (`null` = sin límite) y `planName`, igual que en el catálogo.
   - **`stockAlerts`**: `lowStock`, `outOfStock` y `total`, igual que la campana (2B-1).
   - **`week`**: los **últimos 7 días** con hoy incluido (decisión 4), del más antiguo al más nuevo. Cada día trae `date` (`AAAA-MM-DD` en Chile), `totalClp` y `orders`.
   - **`recentOrders`**: los últimos 5 pedidos de cualquier estado. Cada uno trae `id`, `orderCode`, `customerName`, `totalClp`, `status`, `createdAt`, `itemCount` y `firstItem` (`{ name, quantity }` o `null`).
2. **Swagger:** el endpoint documentado con su esquema.
3. **Refactor menor:** los helpers de hora de Chile pasan de `modules/demo/zoned-time.ts` a `shared/zoned-time.ts`, junto con la constante `STORE_TIME_ZONE`. Ya los usaban inventario y la demo, y ahora también el dashboard.

**Frontend.** Feature nueva `src/features/dashboard/`, que reemplaza el placeholder `views/DashboardView.vue`.

4. **`/dashboard` (mockup P3):**
   - **Encabezado:** el `h1` "Hola, {nombre}" con el subtítulo "Así va tu negocio hoy".
   - **Tarjeta del onboarding:** "Termina de configurar tu tienda" se muestra arriba **solo mientras el onboarding esté incompleto** (decisión 5). "Tu tienda está lista" sale, porque "Compartir catálogo" la reemplaza.
   - **Cuatro tarjetas (`KpiCard`):**
     - **Ventas hoy:** en CLP, con la flecha y el % contra ayer a la misma hora ("vs. ayer a esta hora"). Sin comparación, muestra "Sin ventas ayer a esta hora".
     - **Pedidos pendientes:** lleva a `/pedidos`.
     - **Productos:** "N de 100 disponibles" con "Mejorar plan" (el mismo aviso del catálogo). Sin límite, solo la cantidad. Lleva a `/productos`.
     - **Alertas de stock:** lleva a `/inventario` con el filtro de stock bajo, o de agotados si solo hay agotados.
   - **Accesos rápidos:**
     - **Agregar producto:** desactivado en el límite del plan, con su explicación.
     - **Ver pedidos.**
     - **Compartir catálogo:** abre WhatsApp con el enlace de la vitrina (`whatsappShareUrl`, igual que en 1B-2). Solo aparece con el onboarding completo, porque antes la vitrina no está lista.
     - **Ver reportes.**
   - **"Ventas de la semana"** (decisión 4): barras hechas con HTML y tokens, con el día de la semana debajo, el monto como `title` y hoy destacado. Lleva una **tabla accesible** (`sr-only`) con día, monto y pedidos. Si en los 7 días no hubo ventas, lo dice.
   - **"Últimos pedidos":** por ejemplo, "Juan P. · 2 Marraqueta" (más "y 2 productos más" si el pedido trae otros), con el monto y el estado (`StatusChip kind="order"`). "Ver todos" lleva a `/pedidos`. Si no hay pedidos, lo dice.
5. **Cuatro estados:** cargando (esqueletos), error con "Reintentar", datos y tienda sin pedidos (tarjetas en 0 y mensajes vacíos).
6. **Actualización:** los datos se consultan al entrar a Inicio. Los cambios del catálogo y del inventario los invalidan.

## Accesibilidad y diseño
- **WCAG 2.1 AA:**
  - un `h1` (el saludo, porque en Inicio el header muestra la marca; spec 0D-1);
  - objetivos táctiles de al menos 44 px;
  - todo se puede usar con teclado;
  - la tendencia se comunica con texto, no solo con la flecha o el color.
- **El gráfico** no depende del color ni de pasar el mouse: los montos están en la tabla accesible.
- **Pruebas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo tokens: el ámbar del mockup se reemplaza por `StatusChip` y `AppBadge` (D-26).

## Seguridad y privacidad
- **Datos:** el endpoint solo devuelve datos de la tienda del usuario.
- **Clientes:** el nombre del cliente se muestra abreviado ("Juan P."). No se entregan correos ni teléfonos.

## Criterios de aceptación
1. Con pedidos de hoy y de ayer, "Ventas hoy" suma solo los pedidos no cancelados de hoy (hora de Chile) y compara con ayer hasta la misma hora. Sin ventas ayer, `changePercent` es `null`.
2. "Pedidos pendientes" cuenta los nuevos y los en preparación. "Productos" y "Alertas de stock" coinciden con el catálogo y el inventario.
3. "Ventas de la semana" trae 7 días que terminan hoy, con 0 en los días sin ventas, y la pantalla muestra las barras y la tabla accesible.
4. "Últimos pedidos" muestra los 5 más nuevos, con el cliente abreviado, el resumen, el monto y el estado.
5. **Accesos rápidos:**
   - "Agregar producto" lleva al formulario y se desactiva en el límite.
   - "Compartir catálogo" abre WhatsApp con el enlace de la vitrina.
   - "Ver pedidos" y "Ver reportes" llevan a su pantalla.
6. La tarjeta del onboarding aparece solo con el onboarding incompleto.
7. **Acceso:**
   - otra tienda nunca aparece en los datos;
   - sin sesión, 401;
   - con `admin_plataforma`, 403;
   - sin tienda, 409.
8. **Calidad:**
   - backend y frontend con lint, typecheck, pruebas, build y `npm audit` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/2C-1/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias:**
  - backend: cálculo del porcentaje y los días de la semana en Chile, incluido el cambio de mes;
  - frontend: nombre abreviado, resumen del pedido, alturas de las barras y textos de la tendencia.
- **Integración (Supertest + PostgreSQL):** criterios 1–4 y 7, con un reloj fijo y pedidos en distintos estados y días, incluidos unos de otra tienda.
- **E2E:**
  - la cuenta de la demo, con sus pedidos del seed;
  - una cuenta nueva sin pedidos;
  - la tarjeta del onboarding a medias;
  - axe y capturas a 1920, 1440 y 390 px.
- **En vivo:** con la demo "Panadería Doña Rosa" en el servidor de desarrollo, sin errores ni warnings en la consola.

## Fuera de alcance
- La gestión de pedidos y sus estados (3A-1).
- Los reportes con rangos y gráficos completos (Sprint 3).
- Las ventas por canal.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-18 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Una sola iteración, con el endpoint del resumen y la pantalla juntos.
2. "Ventas hoy" se compara con ayer hasta la misma hora (pedidos no cancelados, hora de Chile).
3. "Pedidos pendientes" = Nuevos + En preparación.
4. El gráfico usa barras simples con HTML y tokens, sin dependencias nuevas, con los últimos 7 días (hoy incluido) y una tabla accesible.
5. "Termina de configurar tu tienda" se muestra solo con el onboarding incompleto; "Tu tienda está lista" se reemplaza por el acceso rápido "Compartir catálogo".

## Resultado
Implementada en la rama `pedro/2c-1-dashboard` (2026-12-18) y revisada manualmente por Pedro (2026-12-18) y mergeada en `main` (PR #29).

**Backend**
- Módulo `dashboard` (rutas → servicio → repositorio), sin migración ni auditoría:
  - **Reglas puras (`dashboard.rules.ts`):** las ventanas de hoy, de ayer hasta la misma hora y de los 7 días se calculan con `shared/zoned-time.ts`; la variación es un entero o `null`.
  - **Repositorio:** SQL con `Prisma.sql`. Los días se agrupan con `AT TIME ZONE 'America/Santiago'`, y el producto del resumen es el de mayor subtotal del pedido (`LEFT JOIN LATERAL`).
  - **Servicio:** reutiliza `storeOfUser` del catálogo (plan y límite) y `summary()` del inventario (alertas), y completa con 0 los días sin ventas.
- **Swagger:** `GET /api/v1/dashboard` con los esquemas `Dashboard` y `DashboardOrder`.

**Frontend**
- `features/dashboard`: API, consulta (`DASHBOARD_KEY`, se vuelve a pedir al entrar a Inicio), lógica pura (`lib/dashboard.ts`), `WeekSalesChart`, `RecentOrders` y `DashboardPage`. Reemplaza `views/DashboardView.vue`.
- **Onboarding:** se retiró `StoreReadyCard` (decisión 5). Su aviso "Publica al menos un producto" (D-22) se mantiene bajo los accesos rápidos cuando no hay productos publicados.
- **Caché:** los cambios del catálogo y del inventario invalidan el dashboard.
- **`KpiCard`:** tiene un slot para una acción secundaria ("Mejorar plan"). Solo se muestra en tarjetas que no son enlace, porque un enlace no puede contener un botón.
- **Ajustes al implementar:**
  - **"Productos" no es un enlace completo:** lleva el botón "Mejorar plan" (abre el mismo aviso del catálogo, ahora exportado como `UpgradeDialog`). `/productos` sigue a un toque en el menú.
  - **Variación en 0 %:** dice "Igual que ayer a esta hora", sin flecha.
  - **Tabla accesible:** `sr-only` no achica una `<table>`; va dentro de un contenedor oculto, porque si no generaba scroll horizontal en móvil.
  - **Barras:** los días pasados usan el azul primario al 45 % para que se distingan del fondo; hoy, el primario completo. El resumen de cada pedido baja de línea en vez de cortarse con "…".
  - **Fechas de los pedidos:** "18/12, 14:30", armadas por partes porque el separador de es-CL cambia según la versión de ICU.
- **E2E existentes ajustadas:** el onboarding terminado ahora verifica "Compartir catálogo"; layouts usa el rol `banner` (las tarjetas nuevas tienen `<header>`) y espera el contenido antes de probar el teclado.

**Verificación**
- **Backend:** lint, typecheck, build y `npm audit` (0 vulnerabilidades) limpios. **254 pruebas** (12 nuevas): 5 unitarias de reglas (hora de Chile, cambio de mes y de año, invierno) y 7 de integración (criterios 1–4 y 7, con reloj fijo, cancelados y otra tienda).
- **Frontend:** lint (sin warnings nuevos), typecheck, `check-tokens`, build y `npm audit --omit=dev` (0 vulnerabilidades) limpios.
  - **CI del PR #29:** el primer intento falló en `check-tokens`, que leyó el código de pedido `#1024` de una prueba como un color hex. En local había fallado también, pero el filtro con que leí la salida ocultó el mensaje. La prueba usa ahora `PED-1024`.
  - **Unitarias:** 290 en total. Son nuevas 13 de `lib/dashboard.ts`, 7 de componentes y de la página, y 1 de `KpiCard`; salieron 3 de la tarjeta retirada.
  - **E2E:** suite completa **84/84**. `dashboard.spec.ts` suma 5 pruebas. Axe no encontró violaciones a 1920, 1440 y 390 px, y las capturas están en `docs/capturas/2C-1/`.
  - `npm audit` completo muestra avisos moderados en `glob` y `minimatch`, que llegan solo en desarrollo a través de `@vue/test-utils`. Su arreglo bajaría la versión de `@vue/test-utils`; el CI audita producción (`--omit=dev --audit-level=high`).
- **En vivo** con la demo "Panadería Doña Rosa", en 1440 y 390 px, sin errores ni warnings en la consola y sin scroll horizontal:
  - **Indicadores:** 4 pedidos pendientes, 6 de 100 productos y 2 alertas (1 agotado · 1 con stock bajo), con el enlace a `/inventario?estado=stock_bajo`.
  - **Semana:** 12 al 18 de diciembre. La demo local se sembró el 17, así que hoy muestra $0 y "Baja de 100 %"; en la base E2E, sembrada hoy, se ven las ventas del día (captura `dashboard-1440.png`).
