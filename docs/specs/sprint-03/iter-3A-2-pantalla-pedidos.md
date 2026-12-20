# Sprint 03 · Iteración 3A-2 — Pantalla de pedidos (P6)
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #32 · **Rama:** `pedro/3a-2-pantalla-pedidos`, creada desde `main` después del merge de 3A-1 (PR #31)
**Referencias:** RB-04 · D-21 · mockup P6 (`gesti_n_de_pedidos.html`) · spec 3A-1 (API de pedidos, decisiones 2, 3 y 5) · specs 2B-2 y 2A-2 (patrones de pantalla) · spec 2C-1 (Inicio) · `.cursorrules` §4 (4 estados, accesibilidad)
---

## Objetivo
Que el emprendedor **atienda sus pedidos desde el celular en pocos toques**: ver qué tiene que hacer, avanzar cada pedido, contactar al cliente y anotar los que le llegan por WhatsApp o en la tienda.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero ver mis pedidos por estado y avanzar cada uno con un botón.
- **Como emprendedor/a**, quiero ver el detalle de un pedido y escribirle al cliente.
- **Como emprendedor/a**, quiero anotar un pedido que me llegó por WhatsApp o en la tienda física.

## Alcance
**Frontend.** Se crea la feature `src/features/orders/` (API, consultas, lógica pura, componentes y páginas), que reemplaza el placeholder `views/PedidosView.vue`. No hay cambios en la API: usa la de 3A-1 y, para elegir productos, la lista del catálogo (2A-1), que ya trae precio y stock.

1. **`/pedidos` (mockup P6):**
   - **Cuatro tarjetas** (`KpiCard`, decisión 5 de 3A-1): Nuevos, En preparación, Despachados y Entregados hoy. Cada una aplica su filtro (Entregados hoy aplica "Entregados").
   - **Filtros con su cantidad:** Todos, Nuevos, En preparación, Despachados, Entregados y Cancelados.
   - **Búsqueda** por código o cliente, mientras se escribe, con 300 ms de espera.
   - **URL:** filtro, búsqueda, página y el pedido abierto viven en la URL (`?estado=&buscar=&pagina=&pedido=`).
2. **Lista** del más nuevo al más antiguo:
   - **Desde tablet**, tabla con Pedido (código y fecha), Cliente, Productos ("10 Hallulla + 5 Empanada de pino"), Total, Estado (`StatusChip`) y Acciones.
   - **En móvil**, tarjetas como en el mockup.
   - **Acciones de cada pedido:** el botón del siguiente paso (Aceptar, Marcar despachado o Marcar entregado) y "Ver detalle". Los entregados y cancelados solo tienen "Ver detalle".
   - **Paginación:** "Anterior / Siguiente" cuando hay más de 20 pedidos.
3. **Avanzar un pedido** (decisión 1):
   - **Aceptar** y **Marcar entregado** funcionan con un clic.
   - **Marcar despachado** pide confirmación y muestra lo que se descontará del stock ("Se descontarán: 2 Marraqueta, 1 Torta de chocolate").
   - **Cancelar** (solo en el detalle) pide confirmación, con un motivo opcional de hasta 160 caracteres.
   - **Al terminar:** un aviso ("Pedido #0291 despachado"), y se refrescan la lista, los contadores, el Inicio y el inventario, porque despachar cambia el stock.
   - **Si la API rechaza el cambio** (por ejemplo, stock insuficiente al despachar), el mensaje se muestra con cada producto que falta y el pedido no cambia.
4. **Detalle del pedido** en un diálogo (decisión 2 de 3A-1), abierto con `?pedido=<id>`:
   - **Contenido:** código, estado, fecha y hora (hora de Chile), canal, cliente, productos con cantidad, precio y subtotal, total y, si está entregado, la fecha de entrega.
   - **Contacto** (decisión 4): "Escribir por WhatsApp" abre `wa.me` con el número del cliente, en otra pestaña; si hay correo, un enlace `mailto:`.
   - **Acciones:** las mismas transiciones que permite la API (`transitions`), incluida Cancelar.
   - **Cerrar** quita `pedido` de la URL, y el foco vuelve al botón que lo abrió. Un pedido que no existe muestra "No encontramos ese pedido".
5. **"Nuevo pedido"** en `/pedidos/nuevo` (decisión 2):
   - **Cliente:** nombre (obligatorio), teléfono y correo opcionales, y canal (WhatsApp o Tienda física).
   - **Productos:** buscador del catálogo que muestra precio y stock disponible. Cada línea tiene cantidad editable y se puede quitar; un producto agotado no se puede agregar, y una cantidad mayor que el stock se avisa antes de enviar.
   - **Total** en vivo, en CLP.
   - **Validación** en el cliente con los mismos límites de la API. Los 422 y 409 de la API se muestran en su campo o línea.
   - **Al guardar:** vuelve a `/pedidos` con el pedido nuevo abierto en su diálogo y el aviso "Pedido #0293 creado".
   - **"Cancelar"** vuelve a la lista sin guardar.
6. **"Nuevo pedido"** se abre desde el encabezado (desde tablet) y desde un botón al final de la lista (en móvil, como el mockup).
7. **Inicio** (decisión 3): cada pedido de "Últimos pedidos" es un enlace a `/pedidos?pedido=<id>`.
8. **Cuatro estados:** cargando (esqueletos), error con "Reintentar", vacío ("Todavía no tienes pedidos" con "Nuevo pedido"; con filtro, "No hay pedidos con este filtro" con "Ver todos") y datos.

## Accesibilidad y diseño
- **WCAG 2.1 AA:**
  - un `h1` (el del header) y etiquetas visibles;
  - objetivos táctiles de al menos 44 px;
  - todo se puede usar con teclado;
  - la tabla tiene `caption` y encabezados de columna.
- **Botones con nombre propio:** "Aceptar pedido #0292", "Ver detalle del pedido #0292".
- **Diálogos:** `<dialog>` nativo (`AppDialog`). Los avisos y resultados se anuncian con `aria-live`.
- **Pruebas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo tokens (`StatusChip kind="order"`).

## Seguridad y privacidad
- **Datos del cliente:** el teléfono y el correo solo aparecen en el detalle.
- **Texto:** los nombres y motivos se muestran como texto, sin `v-html`. El enlace de WhatsApp lleva solo dígitos.

## Criterios de aceptación
1. Con la demo, `/pedidos` muestra los contadores y los pedidos del seed, del más nuevo al más antiguo, con su resumen de productos; los filtros y la búsqueda funcionan y quedan en la URL.
2. Aceptar y Marcar entregado cambian el estado con un clic; Marcar despachado pide confirmación con lo que se descontará y, al confirmar, el stock baja en Inventario.
3. Despachar sin stock suficiente muestra el mensaje que nombra el producto, y el pedido no cambia.
4. El detalle se abre con `?pedido=`, muestra los datos y permite contactar por WhatsApp; cancelar pide confirmación con motivo opcional.
5. "Nuevo pedido" crea un pedido con el código siguiente y lo muestra abierto en la lista; no deja agregar un producto agotado.
6. Desde el Inicio, un pedido de "Últimos pedidos" abre su detalle.
7. **Calidad:**
   - frontend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/3A-2/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias:** parámetros de la URL, resumen de productos, siguiente acción de cada estado, texto de lo que se descontará, enlace de WhatsApp, validación y total del pedido manual; componentes de la lista y del diálogo.
- **E2E** contra la API real: aceptar, despachar y entregar; despachar sin stock; cancelar con motivo; nuevo pedido; el detalle desde el Inicio; axe y capturas a 1920, 1440 y 390 px.
- **En vivo:** con la demo "Panadería Doña Rosa" en el servidor de desarrollo, sin errores ni warnings en la consola.

## Fuera de alcance
- Editar las líneas de un pedido ya creado.
- Los pedidos de la vitrina pública (3B-1) y las notificaciones al cliente.
- Imprimir o exportar pedidos.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("continua", tras la propuesta con las recomendaciones): **1.a · 2.a · 3.a · 4.a**.
1. Aceptar y Marcar entregado con un clic; Marcar despachado pide confirmación y muestra lo que se descontará del stock; Cancelar siempre pide confirmación.
2. "Nuevo pedido" en una página propia (`/pedidos/nuevo`), con buscador de productos, cantidades, total en vivo, cliente, teléfono y canal.
3. Cada pedido de "Últimos pedidos" del Inicio abre su detalle en Pedidos (`/pedidos?pedido=…`).
4. El detalle ofrece "Escribir por WhatsApp" si hay teléfono, y un enlace de correo si hay correo.

## Resultado
Implementada en la rama `pedro/3a-2-pantalla-pedidos` (2026-12-20) y revisada manualmente por Pedro (2026-12-20). Mergeada en `main` (PR #33).

**Frontend**
- **Feature `src/features/orders/`:**
  - API (`orders.api.ts`), consultas (`queries.ts`: lista, detalle e `invalidateOrders`, que refresca pedidos, Inicio, inventario y catálogo) y lógica pura (`lib/orders.ts`: URL, resumen de productos, siguiente acción, confirmaciones, enlace de WhatsApp, validación y total del pedido manual).
  - **Componentes:** `OrderList` (tabla y tarjetas), `OrderDialog` (detalle) y `ConfirmStatusDialog` (despachar y cancelar).
  - **Páginas:** `/pedidos` (`OrdersPage`) y `/pedidos/nuevo` (`NewOrderPage`). Se borró el placeholder `views/PedidosView.vue`.
- **Catálogo:** exporta `useProductList` y el tipo `ProductListItem`, que usa el buscador de "Nuevo pedido".
- **Inicio:** cada pedido de "Últimos pedidos" es un enlace a `/pedidos?pedido=<id>`.
- **Ajustes al implementar:**
  - **Tabla desde 1280 px** (no desde tablet): a 1024 px la columna de acciones no cabía. En móvil y tablet se usan tarjetas, en dos columnas desde 768 px. Los contadores van en 1 columna en móvil, 2 desde 640 px y 4 desde 1280 px.
  - **Foco:** tras un cambio hecho desde el detalle, el foco va al aviso del diálogo (que también se anuncia); al cerrar el detalle vuelve al botón "Detalle" del pedido.
  - **Corrección transversal (`app/router/effects.ts`):** al cambiar solo los parámetros de la misma pantalla (búsqueda, filtros, `?pedido=`) el foco ya no salta al `h1`. Antes, al escribir en los buscadores de Productos, Inventario y Pedidos, el foco se iba al título a los 300 ms. Cambiar de página (`?pagina=`) sigue volviendo arriba.
  - El E2E de layouts medía el texto del placeholder de Pedidos; ahora mide el botón "Nuevo pedido" del final de la lista.

**Verificación**
- **Frontend:**
  - Lint con check-tokens, typecheck, build y `npm audit --omit=dev` (0 vulnerabilidades) limpios; revisé el código de salida de cada uno.
  - **316 pruebas unitarias:** 19 nuevas de la lógica, 8 de componentes y el caso nuevo de `effects.test.ts`.
  - **E2E completo: 94/94** (10 nuevos en `orders.spec.ts`: criterios 1–7, pedido inexistente y axe con capturas a 1920, 1440 y 390 px en `docs/capturas/3A-2/`).
- **En vivo** con la demo "Panadería Doña Rosa" en el servidor de desarrollo:
  - despaché el #0291 (aviso "Pedido #0291 despachado");
  - despachar el #0288 sin Sopaipillas muestra "Sopaipillas está agotado; el pedido lleva 20." y el pedido no cambia;
  - cancelé el #0289 con motivo desde el detalle;
  - creé el #0293 desde "Nuevo pedido" a 390 px (WhatsApp, 5 Hallulla y 1 Marraqueta);
  - el enlace del Inicio abre su detalle;
  - escribir en el buscador de Inventario ya no saca el foco del campo.
  - La consola solo registró el 409 esperado del despacho sin stock y un 502 mientras la API de desarrollo arrancaba.
