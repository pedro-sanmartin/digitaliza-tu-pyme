# Sprint 02 · Iteración 2B-2 — Pantalla de inventario (P5)
**Estado:** ✅ Spec aprobada (2026-12-18, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #26 · **Rama:** `pedro/2b-2-pantalla-inventario`, creada desde `main` después del merge de 2B-1 (PR #25)
**Referencias:** RB-03 · D-14, D-17 · mockup P5 (`gesti_n_de_inventario.html`) · spec 2B-1 (API de inventario) · spec 0D-1 (layout de tienda) · spec 2A-2 (patrones de pantalla) · `.cursorrules` §4 (4 estados, accesibilidad)
---

## Objetivo
Que el emprendedor **vea en segundos qué le falta y lo reponga desde el celular**: un aviso cuando algo se está acabando, la lista con lo urgente primero, reponer o corregir con dos toques, revisar qué cambió y bajar su inventario a Excel.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero enterarme desde cualquier pantalla de que algo se está agotando.
- **Como emprendedor/a**, quiero reponer o corregir el stock de un producto y ver su historial.
- **Como emprendedor/a**, quiero ajustar cuándo me avisa cada producto (stock mínimo).
- **Como emprendedor/a**, quiero exportar mi inventario.

## Alcance
**Frontend.** Se crea la feature `src/features/inventory/`, con su API, consultas, componentes y páginas. Reemplaza el placeholder `views/InventarioView.vue`. No hay cambios en la API, salvo que el cliente HTTP aprende a descargar archivos.

1. **`/inventario` (mockup P5)**:
   - **Aviso** cuando hay alertas, por ejemplo "1 producto agotado y 1 con stock bajo. Revisa y repón antes de que se agoten." Su botón "Ver productos" aplica el filtro Stock bajo, o Agotado si solo hay agotados.
   - **Tres tarjetas** con los contadores de toda la tienda (`KpiCard`): "Productos en stock" (con al menos 1 unidad), "Stock bajo" y "Agotados". Cada tarjeta aplica su filtro.
   - **Filtros con su cantidad:** Todos (N), Normal (N), Stock bajo (N) y Agotado (N).
   - **Búsqueda:** por nombre o SKU, mientras se escribe, con 300 ms de espera.
   - **URL:** los filtros, la búsqueda y la página viven en la URL (`?estado=&buscar=&pagina=`), igual que en el catálogo.
2. **Lista, con lo urgente primero (2B-1):**
   - **Desde tablet**, tabla con Producto (foto, nombre y SKU), Stock actual, Stock mínimo, Estado (`StatusChip`) y Acciones.
   - **En móvil**, tarjetas como en el mockup.
   - **Acciones:** el lápiz ("Actualizar stock de Marraqueta") y, si el producto tiene stock bajo o está agotado, el botón "Reponer" o "Reponer urgente".
   - **Paginación:** "Anterior / Siguiente" cuando hay más de 20 productos.
   - **Productos ocultos:** se marcan como "Oculto".
3. **Cuatro estados:**
   - **Cargando:** esqueletos.
   - **Vacío:** sin productos, "Todavía no tienes productos" con "Agregar producto"; con filtros, "No hay productos con este filtro" con "Ver todos".
   - **Error:** "Reintentar".
   - **Datos:** la lista.
4. **Diálogo del producto** (decisión 1.a), con tres pestañas accesibles (`tablist`):
   - **Reponer:** cantidad (entero ≥ 1) y motivo opcional. Muestra "Quedarás con N unidades".
   - **Corregir stock:** el valor real (entero ≥ 0) y un motivo obligatorio, con sugerencias "Conteo", "Merma" y "Vencido". Muestra la diferencia ("−3 unidades").
   - **Historial:** los últimos 20 movimientos con fecha (hora de Chile), tipo, cantidad con signo y motivo. Si no hay movimientos, lo dice.
   - **Arriba del diálogo:** el stock actual, el estado y el **stock mínimo**, editable con "Guardar mínimo".
   - **Validación y errores:** se valida en el cliente, y los 422 de la API se muestran en su campo.
   - **Al guardar:** el diálogo se cierra, aparece el aviso "Stock de Marraqueta actualizado: 15 unidades" y se refrescan la lista, los contadores y la campana.
   - **Apertura directa:** el botón "Reponer" abre el diálogo en la pestaña Reponer, y el lápiz también.
5. **Campana en el encabezado** de todas las pantallas de la tienda (decisión 2.a; D-17, solo dentro de la app):
   - **Ícono:** muestra el total de alertas y tiene nombre accesible ("Alertas de stock: 2").
   - **Panel:** al tocarla se abre un panel con "N agotados" y "N con stock bajo". Cada línea lleva a `/inventario` con su filtro.
   - **Sin alertas:** el panel dice "Todo tu stock está en orden".
   - **Teclado:** el panel se cierra con Escape, al hacer clic fuera o al navegar, y el foco vuelve a la campana.
   - **Sin tienda o con error:** la campana se muestra sin número y no rompe la pantalla.
6. **"Configurar alertas"** (decisión 3.a):
   - **Qué abre:** un diálogo que explica la regla ("te avisamos cuando el stock llega al mínimo") y lista los productos de la página actual con su stock mínimo.
   - **Cómo se guarda:** cada fila se guarda sola con su botón "Guardar", avisa "Guardado" y muestra un error si algo falla.
7. **Exportar inventario:**
   - **Qué descarga:** el CSV de 2B-1 con el filtro y la búsqueda actuales, usando el token de la sesión.
   - **Nombre del archivo:** el que entrega la API.
   - **Mientras descarga:** "Exportando…".
   - **Si falla:** un aviso.
8. **"Agregar producto"** lleva a `/productos/nuevo`.
   - **En móvil:** los tres botones del mockup (Agregar, Exportar y Configurar alertas) van al final de la pantalla.
   - **Desde tablet:** Exportar y Configurar van en el encabezado.
9. **Actualización** (decisión 4.a):
   - **La campana** se consulta al entrar a cada pantalla, después de cada cambio de stock y cada 60 segundos mientras la pestaña está visible. Usa TanStack Query con `refetchInterval` y no consulta en segundo plano.
   - **Los cambios** invalidan el inventario, la campana y el catálogo, porque el estado del stock también se ve en Productos.
10. **Navegación:** el enlace provisional "Ver inventario" del catálogo en móvil se mantiene, porque la barra inferior no tiene Inventario (decisión 2.a de 0D-1). Ahora también se llega desde la campana.

## Accesibilidad y diseño
- **WCAG 2.1 AA:**
  - un `h1` (el del header) y etiquetas visibles;
  - objetivos táctiles de al menos 44 px;
  - todo se puede usar con teclado;
  - la tabla tiene `caption` y encabezados de columna.
- **Diálogos:** `<dialog>` nativo (`AppDialog`). Las pestañas tienen `role="tablist"`, `aria-selected` y flechas izquierda y derecha.
- **Anuncios:** los resultados y los avisos de guardado se anuncian con `aria-live`.
- **Pruebas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo se usan tokens del sistema de diseño: el ámbar del mockup no es token (D-26), así que se usa `StatusChip`.

## Seguridad y privacidad
- **CSV:** se descarga con `fetch` y el token de la sesión, nunca con un enlace que exponga el token.
- **Texto:** los nombres y los motivos se muestran como texto, sin `v-html`.

## Criterios de aceptación
1. Con la demo, la pantalla muestra:
   - el aviso;
   - las tarjetas con 5 en stock, 1 con stock bajo y 1 agotado;
   - los filtros Todos (6), Normal (4), Stock bajo (1) y Agotado (1);
   - primero Sopaipillas, luego la Torta de chocolate.

   Filtrar, buscar y paginar actualizan la URL y se mantienen al recargar o volver atrás.
2. Se ven los cuatro estados: cargando, vacío (con y sin filtros), error con reintento y datos.
3. **Cambios de stock desde el diálogo:**
   - Reponer suma y actualiza la fila, los contadores y la campana.
   - Corregir sin motivo se rechaza en el cliente, y al mismo valor muestra el error de la API.
   - El historial muestra los movimientos nuevos arriba.
   - Cambiar el mínimo recalcula el estado.
4. La campana muestra el total y su panel lleva al filtro correcto. Se usa con teclado y Escape la cierra.
5. "Configurar alertas" guarda el mínimo de una fila y muestra "Guardado".
6. "Exportar inventario" descarga `inventario-AAAA-MM-DD.csv` con el filtro actual.
7. **Calidad:**
   - lint, typecheck, `check-tokens`, pruebas unitarias, build y E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/2B-2/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):**
  - parámetros de la URL y de la consulta;
  - texto del aviso;
  - validación de reponer, corregir y mínimo;
  - la descarga del cliente HTTP (nombre del archivo y refresh ante un 401);
  - las pestañas del diálogo y la campana.
- **E2E (Playwright, API real):**
  - la pantalla con datos, filtros y URL;
  - reponer, corregir e historial;
  - el mínimo;
  - la campana y su panel;
  - configurar alertas;
  - la exportación;
  - los estados vacío y error;
  - axe y capturas a 1920, 1440 y 390 px.
- **En vivo:** con la demo "Panadería Doña Rosa" en el servidor de desarrollo, sin errores ni warnings en la consola.

## Fuera de alcance
- Descontar stock al despachar pedidos (3A-1).
- Alertas por correo o push (fuera del MVP, D-17).
- Editar el mínimo de todos los productos de una vez.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-18 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a**.
1. Un diálogo por producto con pestañas Reponer, Corregir stock e Historial, y el stock mínimo en el mismo diálogo. "Reponer" abre directo esa pestaña.
2. Campana con el total. Al tocarla, un panel con "N agotados" y "N con stock bajo", cada uno con enlace a Inventario filtrado.
3. "Configurar alertas" abre la lista de productos con su mínimo, editable fila por fila, y cada fila se guarda sola.
4. La campana y los números se actualizan al entrar a cada pantalla, después de cada cambio y cada 60 segundos mientras la pestaña está abierta.

## Resultado
Implementada en la rama `pedro/2b-2-pantalla-inventario` (2026-12-18), revisada manualmente por Pedro (2026-12-18) y mergeada en `main` (PR #27).

**Frontend**
- `features/inventory`: API, consultas, lógica pura (`lib/inventory.ts`), componentes y la página `InventoryPage.vue`.
  - **Componentes:** `InventoryList` (tabla y tarjetas), `StockDialog` (pestañas con el patrón ARIA y flechas), `MovementHistory`, `AlertSettingsDialog` e `InventoryBell`.
  - **Rutas:** `inventoryRoutes` reemplaza el placeholder `views/InventarioView.vue`.
- **Campana:**
  - `StoreLayout` tiene un slot `header-end` y `App.vue` pone ahí la campana, así `shared` no depende de una feature.
  - Solo consulta si la tienda existe. Sin ella, la API respondería 409 y el navegador lo anotaría en la consola, por ejemplo en "Mi cuenta" sin tienda.
- **Cliente HTTP:** `http.download()` descarga archivos con el mismo token y el mismo refresh ante un 401, y lee el nombre del `Content-Disposition` (sin barras, para evitar rutas).
- **Caché:** reponer, corregir y el mínimo invalidan el inventario, la campana y el catálogo. Los cambios del catálogo también invalidan el inventario.
- **Ajustes al implementar:**
  - **Foco:** si un cambio mueve la fila (lo urgente va primero), el foco vuelve al lápiz del producto cuando la lista termina de actualizarse (WCAG 2.4.3). Lo detectó el E2E.
  - **"Configurar alertas":**
    - Guarda una copia de la lista al abrirse, así guardar un mínimo no saca la fila aunque deje de cumplir el filtro.
    - Si se abre antes de que cargue la lista, se llena cuando llegan los datos.
    - Cada fila tiene un botón con nombre propio ("Guardar mínimo de Marraqueta"), y la etiqueta va a todo el ancho para que los nombres largos no desalineen el botón.
  - **Filtros en móvil:** los chips bajan a una segunda línea en vez de mostrar una barra de scroll.
  - **Fechas del historial:** formato de 24 horas, en la hora de Chile.

**Verificación**
- **Frontend:** lint (sin warnings nuevos), typecheck, `check-tokens`, build y `npm audit --omit=dev` (0 vulnerabilidades) limpios.
  - **Unitarias:** 272 en total. Son nuevas 14 de reglas en `inventory.test.ts`, 7 de componentes y 7 del cliente HTTP.
  - **E2E:** suite completa **79/79**. `inventory.spec.ts` suma 11 pruebas y pasó 3 veces seguidas (33/33). Axe no encontró violaciones a 1920, 1440 y 390 px, y las capturas están en `docs/capturas/2B-2/`.
- **En vivo** con la demo "Panadería Doña Rosa", en 1440 y 390 px, sin errores ni warnings en la consola:
  - **Pantalla:** el aviso, los contadores 5 · 1 · 1 y los filtros Todos (6), Normal (4), Stock bajo (1) y Agotado (1).
  - **Stock de la Torta de chocolate:** repuse 2 (quedó en 5, todavía en stock bajo), revisé el historial y corregí a 3 con "Conteo". Estos movimientos de prueba quedaron en el historial.
  - **Campana:** su panel lleva al filtro.
  - **CSV:** se descargó `inventario-2026-12-18.csv`, con BOM.
  - **"Configurar alertas":** muestra "Guardado". Lo probé guardando el mismo mínimo de la Torta, así que la demo no cambió.
