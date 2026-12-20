# Sprint 03 · Iteración 3A-1 — API de pedidos
**Estado:** ✅ Spec aprobada (2026-12-18, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #30 · **Rama:** `pedro/3a-1-api-pedidos`, creada desde `main` después del merge de 2C-1 (PR #29)
**Referencias:** RB-04, RB-03, RB-07 · D-21 · mockup P6 (`gesti_n_de_pedidos.html`) · `LINEAR_ESTRUCTURA` [3A-1] · specs 2B-1 (inventario) y 0E-1 (pedidos del seed) · `.cursorrules` §5, §8 · perfil API
---

## Objetivo
Que el emprendedor **atienda sus pedidos de principio a fin**: verlos por estado, aceptarlos, despacharlos (descontando el stock), entregarlos o cancelarlos, y anotar los que recibe por WhatsApp o en la tienda física. Esta iteración entrega la API; la pantalla P6 llega en 3A-2 (decisión 1).

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero ver mis pedidos por estado y saber cuántos tengo que atender.
- **Como emprendedor/a**, quiero avanzar cada pedido (aceptar, despachar, entregar) o cancelarlo, y que el stock se descuente solo al despachar.
- **Como emprendedor/a**, quiero anotar un pedido que me llegó por WhatsApp o en la tienda física.

## Alcance
**Backend** (módulo nuevo `orders`, por capas). Todas las rutas exigen sesión y rol `admin_tienda`, y operan solo sobre la tienda del usuario: un pedido o un producto de otra tienda se trata igual que uno inexistente. Sin tienda → 409.

1. **Migración nueva `ventas_entregado_en`** (consecuencia de la decisión 5: "Entregados hoy" necesita saber cuándo se entregó cada pedido):
   - Columna `entregado_en` (`timestamptz`, nula) en `ventas`, con un índice `(tienda_id, entregado_en)`.
   - Los pedidos que ya están `entregado` reciben `entregado_en = creado_en`.
   - CHECK: un pedido tiene `entregado_en` **si y solo si** está `entregado`.
   - El seed de la demo la llena igual (`entregado_en = creado_en`). No se usa `migrate reset`.
2. **`GET /api/v1/orders`**:
   - **Query:** `estado` (`todos` · `nuevo` · `en_preparacion` · `despachado` · `entregado` · `cancelado`), `buscar` (código del pedido o nombre del cliente, sin mayúsculas ni tildes) y `pagina` (de a 20).
   - **Orden:** del más nuevo al más antiguo.
   - **`items`:** id, código, cliente, canal, total, estado, fecha de creación y las líneas (`{ name, quantity }`, de mayor a menor subtotal), para el resumen "10 Hallulla + 5 Empanada de pino" del mockup.
   - **`summary`** de toda la tienda, sin filtros (decisión 5): `total`, un contador por estado y `deliveredToday` (entregados hoy, en la hora de Chile). Son los indicadores y los contadores de los filtros.
   - **`pagination`**, igual que en el catálogo.
3. **`GET /api/v1/orders/{id}`** — el detalle (decisión 2; la pantalla lo mostrará en un diálogo):
   - Datos del cliente (nombre, teléfono y correo), canal, código, estado, fechas (`createdAt` y `deliveredAt`), subtotal y total.
   - Líneas con producto, cantidad, precio unitario y subtotal.
   - `transitions`: los estados a los que puede pasar ahora (RB-04), para que la pantalla no repita la regla.
4. **`PATCH /api/v1/orders/{id}/status`** — avanzar o cancelar (RB-04):
   - **Cuerpo:** `status` (`en_preparacion` · `despachado` · `entregado` · `cancelado`) y `reason` opcional, de hasta 160 caracteres, **solo al cancelar** (decisión 5; queda en la auditoría).
   - **Transiciones válidas:**
     - `nuevo` → `en_preparacion` (Aceptar) o `cancelado`;
     - `en_preparacion` → `despachado` o `cancelado`;
     - `despachado` → `entregado`.
     - Cualquier otra (por ejemplo, `entregado` → `nuevo`, o cancelar un despachado) → **409** con un mensaje claro.
   - **Despachar (D-21):** dentro de una transacción, bloquea el pedido y el inventario de cada producto (en orden fijo, para evitar bloqueos cruzados), vuelve a revisar el stock y registra un movimiento `salida` por línea con el motivo "Pedido #0292".
     - Si algún producto no alcanza → **409** que nombra cada producto que falta ("Solo queda 1 unidad de Marraqueta; el pedido lleva 2."), y el pedido sigue en preparación sin tocar nada.
   - **Entregar:** guarda `entregado_en` con la hora actual.
   - **Cancelar** un nuevo o en preparación no genera movimientos de stock.
   - **Responde** el detalle actualizado.
5. **`POST /api/v1/orders`** — pedido manual, "Nuevo pedido" (decisión 3):
   - **Cuerpo:**
     - `customerName` (2 a 140 caracteres);
     - `customerPhone` opcional, celular chileno, que se guarda como `+569XXXXXXXX` (igual que el WhatsApp de la tienda);
     - `customerEmail` opcional;
     - `channel`: `tienda_fisica` o `whatsapp`;
     - `items`: de 1 a 30 líneas `{ productId, quantity }`, sin productos repetidos y con cantidades enteras de 1 a 1.000.000.
   - **Precios:** se copian del catálogo en ese momento (RB-07); subtotal = total.
   - **Productos:** cualquiera de la tienda, publicado o no. Uno que no es de la tienda → 422 en esa línea.
   - **Stock:** control blando (D-21): si una línea pide más de lo que hay → **409** que nombra el producto. No reserva stock.
   - **Estado inicial:** siempre `nuevo` (decisión 3).
   - **Código** (decisión 4): correlativo por tienda que sigue al mayor existente, con 4 dígitos como mínimo (`#0293` después de `#0292`). Se calcula con la fila de la tienda bloqueada, así dos pedidos simultáneos no reciben el mismo número. 3B-1 usará la misma función.
   - **Responde 201** con el detalle.
6. **Auditoría** (`.cursorrules` §8): acciones `order.create`, `order.accept`, `order.dispatch`, `order.deliver` y `order.cancel`, con el estado anterior y el nuevo, el motivo al cancelar, el actor, la tienda y el correlation id.
7. **Swagger** con los endpoints y sus esquemas.

## Seguridad y privacidad
- **Acceso a recursos ajenos (BOLA):** cada endpoint con id se prueba con dos tiendas.
- **Validación:** zod en cuerpo, parámetros y query (campos desconocidos se rechazan); montos y cantidades enteros (RB-07).
- **Datos del cliente:** el teléfono y el correo solo aparecen en el detalle, no en la lista. No se registran en los logs.

## Criterios de aceptación
1. La lista filtra por estado y busca por código o cliente; el resumen cuenta cada estado y los entregados hoy en la hora de Chile.
2. El detalle trae las líneas, los datos del cliente y las transiciones posibles.
3. Aceptar, despachar y entregar siguen RB-04; una transición inválida (por ejemplo, `entregado` → `nuevo`, o cancelar un despachado) → 409.
4. Despachar descuenta el stock con un movimiento `salida` por línea, auditado. Sin stock suficiente → 409 que nombra el producto, y el pedido sigue en preparación sin movimientos.
5. Cancelar un pedido nuevo o en preparación no genera movimientos y guarda el motivo en la auditoría.
6. El pedido manual parte como `nuevo`, con los precios del catálogo y el código correlativo siguiente; dos pedidos simultáneos reciben códigos distintos. Un producto de otra tienda → 422 y sin stock suficiente → 409.
7. Dos despachos simultáneos del mismo pedido descuentan el stock una sola vez.
8. Un pedido de otra tienda → 404; sin sesión 401; `admin_plataforma` 403; sin tienda 409.
9. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger; CI en verde; E2E del frontend en verde.

## Plan de pruebas
- **Unitarias:** transiciones de RB-04, formato del código correlativo, mensajes de stock insuficiente y validación de los cuerpos.
- **Integración (Supertest + PostgreSQL):** criterios 1–8, con un reloj fijo, incluidas las carreras de dos despachos y de dos pedidos manuales.
- **Migración:** el CHECK de `entregado_en` y el seed de la demo con la columna llena.
- **En vivo:** los endpoints contra la API de desarrollo con la demo "Panadería Doña Rosa" y Swagger.

## Fuera de alcance
- La pantalla P6 (3A-2) y el enlace desde "Últimos pedidos" del Inicio.
- Los pedidos de la vitrina pública (3B-1).
- Editar las líneas de un pedido ya creado, los pagos de pedidos y las notificaciones al cliente.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-18 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Pedidos en dos iteraciones: **3A-1 API** y **3A-2 pantalla**.
2. El detalle del pedido se muestra en un diálogo sobre la lista, con el pedido abierto en la URL (`/pedidos?pedido=…`), para que el Inicio pueda llevar directo a uno.
3. El pedido manual parte siempre como Nuevo y sigue el flujo normal; el stock se descuenta al despacharlo (D-21).
4. Número correlativo por tienda que sigue al último, calculado con bloqueo.
5. Indicadores como en el mockup (Nuevos, En preparación, Despachados, Entregados hoy), filtro adicional "Cancelados", y cancelar con confirmación y motivo opcional que queda en la auditoría.

## Resultado
Implementada en la rama `pedro/3a-1-api-pedidos` (2026-12-18) y revisada manualmente por Pedro (2026-12-18). Mergeada en `main` (PR #31).

**Backend**
- **Migración `20261218163441_ventas_entregado_en`:**
  - columna e índice;
  - relleno de los entregados con su fecha de creación;
  - CHECK `ventas_entregado_en_chk`.
  - Se aplicó en desarrollo con `migrate dev`, sin `reset`.
  - El seed de la demo y el script de usuarios E2E llenan la fecha en los pedidos entregados.
- **Módulo `orders`** (rutas → servicio → repositorio):
  - **Reglas puras (`orders.rules.ts`):** transiciones de RB-04, mensajes de transición inválida, código correlativo y mensajes de stock insuficiente.
  - **Lista:** las líneas de cada pedido salen en la misma consulta (`json_agg`), y los contadores con `count(*) FILTER (...)`. La búsqueda reutiliza `searchable` y `likeEscape` del catálogo, para nombres sin tildes y códigos.
  - **Transiciones:** en una transacción, bloquean el pedido con `FOR UPDATE`.
  - **Despachar:** bloquea el inventario de cada producto en orden de id con `InventoryRepository.lock`, junta **todos** los faltantes antes de responder 409 y, si alcanza, registra una salida por línea con `changeStock`.
  - **Pedido manual:** valida que los productos sean de la tienda y que alcance el stock. Después, en una transacción, bloquea la fila de la tienda, toma el mayor código `#N` y crea el pedido con la hora del reloj inyectado.
  - **Auditoría:** `order.create` no guarda el teléfono ni el correo del cliente.
- **El dashboard** reutiliza `ORDER_STATUSES` de `orders.schemas.ts`.
- **Swagger:** los 4 endpoints, con los esquemas `OrderList`, `OrderListItem`, `OrderSummary`, `OrderDetail`, `OrderResponse`, `CreateOrderBody` y `OrderStatusBody`.
- **Ajuste al implementar:** el mensaje de stock concuerda en singular ("Solo queda 1 unidad de Marraqueta…") y dice "está agotado" si no queda nada.

**Verificación**
- **Backend:**
  - Lint, typecheck (incluye `scripts/` y `tests/`), build y `npm audit --omit=dev` (0 vulnerabilidades) limpios; revisé el código de salida de cada uno.
  - **275 pruebas:**
    - 10 unitarias nuevas en `orders-rules.test.ts`: transiciones, código, mensajes y cuerpos;
    - 11 de integración en `orders.test.ts`: criterios 1–8, incluidos tres despachos simultáneos (uno pasa, el stock baja una vez), cinco pedidos manuales simultáneos (#0001 a #0005) y el CHECK de la migración.
  - Las pruebas del dashboard, del catálogo y del esquema crean ahora los pedidos entregados con su fecha. El total de CHECK sube a 29.
- **Frontend:** sin cambios; la suite E2E completa pasó **84/84** con la migración y el seed nuevos.
- **En vivo** contra la API de desarrollo con la demo "Panadería Doña Rosa" (solo lecturas y escrituras que deben rechazarse; la demo no cambió):
  - **Resumen:** 292 pedidos (2 nuevos, 2 en preparación, 1 despachado, 287 entregados). "Entregados hoy" da 0 porque la demo local se sembró el 17.
  - **Lista:** "10 Hallulla + 5 Empanada de pino" en el #0289.
  - **Rechazos esperados:**
    - cancelar el despachado #0290 → 409 "Este pedido está despachado: no se puede cancelar.";
    - pasar un nuevo a entregado → 409;
    - pedido manual de Sopaipillas (agotado) → 409 que nombra el producto.
  - **Búsqueda:** "muñoz" encuentra a Ana Muñoz y a Diego Muñoz.
  - **Swagger UI:** sin errores ni warnings en la consola.
