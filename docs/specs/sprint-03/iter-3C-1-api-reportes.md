# Sprint 03 · Iteración 3C-1 — API de reportes de ventas
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #38 · **Rama:** `pedro/3c-1-api-reportes`, creada desde `main` después del merge de 3B-2 (PR #37)
**Referencias:** P7 (`docs/mockups/reportes_de_ventas.html`) · D-08 (qué incluye cada plan) · D-13 (gráficos propios) · D-14 (CSV e impresión) · RB-07 (montos enteros) · spec 2C-1 (ventas del Inicio) · `.cursorrules` §7, §8
---

## Objetivo
Que el emprendedor **sepa cuánto vendió, qué se vende más y por dónde le llegan los pedidos**, con las mismas cifras que ya ve en el Inicio. Esta iteración entrega la API y la exportación CSV; la pantalla P7 (con impresión a PDF y "Compartir resumen") llega en 3C-2 (decisión 1).

## Historias de usuario (por rol)
- **Como emprendedor/a con el plan gratuito**, quiero ver mis ventas de los últimos 7 días: total, pedidos, ticket promedio, ventas por día y productos más vendidos.
- **Como emprendedor/a con el Plan Emprendedor**, quiero además elegir el período, compararlo con el anterior, ver las ventas por canal y descargarlas para abrirlas en Excel.

## Alcance
**Backend** (módulo nuevo `reports`, por capas; solo lectura salvo la auditoría de la exportación). Rutas con sesión y rol `admin_tienda`; siempre sobre la tienda del usuario de la sesión, nunca un id en la URL.

1. **Qué es una venta** (decisión 2): un pedido **no cancelado**, contado por su **fecha de creación en la hora de Chile** (`America/Santiago`). Es la misma regla del Inicio (2C-1), así las dos pantallas muestran las mismas cifras. Un pedido en cualquier estado salvo `cancelado` cuenta (nuevo, en preparación, despachado o entregado).
2. **Período** (decisión 4), en el query `period`:
   - `7d` (por defecto): los últimos 7 días, hoy incluido;
   - `30d`: los últimos 30 días, hoy incluido;
   - `month`: desde el día 1 del mes actual hasta hoy;
   - `last_month`: el mes calendario anterior completo;
   - `custom`: con `from` y `to` (`AAAA-MM-DD`, ambos incluidos). `from` ≤ `to`, `to` no puede ser posterior a hoy y el rango es de **máximo 366 días**.
   - `from` y `to` solo se aceptan con `custom`; cualquier otro parámetro se rechaza (422).
3. **Plan** (decisión 3, D-08), según `planes.reportes_avanzados` del plan de la tienda:
   - **Sin reportes avanzados (plan gratuito):** solo `period=7d`. Otro período → **403** "Los reportes avanzados son parte del Plan Emprendedor." La respuesta trae `comparison` y `channels` en `null`.
   - **Con reportes avanzados (Plan Emprendedor):** todos los períodos, la comparación y los canales.
   - La respuesta indica `advanced` y el nombre del plan, para que la pantalla muestre lo bloqueado.
4. **`GET /api/v1/reports/sales`** responde:
   - **`period`:** clave, `from`, `to` y número de días.
   - **`summary`:**
     - `salesClp`: suma de los totales;
     - `orders`: cantidad de pedidos;
     - `averageTicketClp`: `salesClp / orders` redondeado, o `null` sin pedidos;
     - `topProduct`: nombre y unidades del más vendido, o `null`.
   - **`series`:** las ventas en el tiempo para el gráfico, **con todos los tramos aunque estén en 0**:
     - por **día** hasta 31 días;
     - por **semana** (de lunes a domingo, recortada al período) hasta 92 días;
     - por **mes** (recortado al período) por sobre eso.
     - Cada tramo trae `start`, `end`, `totalClp` y `orders`.
   - **`topProducts`:** hasta 5 productos por unidades vendidas (desempate: monto y luego nombre), con id, nombre, unidades y monto.
   - **`comparison`** (solo avanzado): el período anterior de la misma cantidad de días, justo antes, con sus fechas, su venta y la variación porcentual (`null` si antes no hubo ventas). Misma regla que el Inicio.
   - **`channels`** (solo avanzado): los tres canales (`tienda_fisica`, `web`, `whatsapp`) con pedidos, monto y porcentaje del monto total, ordenados por monto. Los porcentajes son enteros que suman 100 (o 0 si no hubo ventas).
   - Una cuenta sin tienda → 409 "Crea tu tienda antes de ver tus reportes."
5. **`GET /api/v1/reports/sales.csv`** — exportación (D-14), **solo con reportes avanzados** (en el plan gratuito → 403, incluso con 7 días). Mismo query y mismas reglas de período:
   - una fila por pedido (venta) del período, del más antiguo al más nuevo;
   - columnas: Código, Fecha, Hora, Cliente, Canal, Estado, Productos (p. ej. "2 Hallulla + 1 Marraqueta") y Total (CLP, entero sin puntos);
   - formato para Excel en español: separador `;`, UTF-8 con BOM y saltos `CRLF`; los textos con `;`, comillas o saltos van entre comillas;
   - **protección contra fórmulas:** una celda que empieza con `=`, `+`, `-`, `@`, tabulación o retorno de carro se antepone con `'`;
   - `Content-Disposition: attachment; filename="ventas-<slug>-<from>-al-<to>.csv"` y `Cache-Control: no-store`;
   - **auditoría** `report.export` (`.cursorrules` §8, exportación de datos): actor, tienda, período y número de filas, **sin datos de clientes**.
6. **Seed de la demo** (decisión 3): la tienda demo queda en el **Plan Emprendedor**, para que la demo muestre los reportes completos. La prueba del seed lo comprueba. El plan gratuito se prueba con cuentas nuevas.
7. **Swagger:** los 2 endpoints con sus esquemas, el 403 por plan y el tipo `text/csv`.

## Seguridad y privacidad
- **Aislamiento por tienda:** cada consulta filtra por la tienda del usuario de la sesión; las ventas de otra tienda nunca entran en los totales ni en el CSV (prueba negativa).
- **Validación:** zod con `strictObject` en el query; fechas reales (`2026-02-30` → 422); rango máximo de 366 días para acotar el costo de la consulta.
- **Plan:** se valida en el servidor; ocultar la opción en la pantalla no es la protección.
- **Datos del cliente (Ley 19.628):** el JSON no trae datos de clientes. El CSV trae solo el **nombre** del cliente (no su teléfono ni su correo), porque es la venta del propio emprendedor y le sirve para cuadrar; la auditoría no guarda nombres.
- **Montos** enteros en CLP (RB-07), sumados en la base de datos.

## Criterios de aceptación
1. Con el plan gratuito, `GET /reports/sales` devuelve los últimos 7 días: total, pedidos, ticket promedio, más vendido, 7 días en la serie (con los días sin ventas en 0) y los 5 más vendidos, con `comparison` y `channels` en `null`. Las cifras coinciden con el Inicio.
2. Los pedidos cancelados y los de otras tiendas no cuentan. Un pedido creado a las 23:30 de Chile cuenta en ese día, aunque en UTC ya sea el día siguiente.
3. Con el plan gratuito, otro período o el CSV → 403 con el mensaje del Plan Emprendedor.
4. Con el Plan Emprendedor, cada período (`7d`, `30d`, `month`, `last_month`, `custom`) calcula sus fechas en la hora de Chile, con la serie por día, semana o mes según su largo, la comparación con el período anterior y los canales con porcentajes que suman 100.
5. Un rango inválido (fechas que no existen, `from` > `to`, `to` en el futuro, más de 366 días, `from` sin `custom` o un parámetro desconocido) → 422 en su campo.
6. El CSV abre en Excel con tildes y columnas correctas, protege las celdas que parecen fórmulas, se descarga con su nombre y registra `report.export` sin datos de clientes.
7. La demo queda en el Plan Emprendedor.
8. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger; CI en verde; E2E del frontend en verde.

## Plan de pruebas
- **Unitarias:** cálculo de los períodos (inicio y fin de mes, cambio de horario de Chile, año bisiesto), tramos de la serie, porcentajes que suman 100, escape de CSV y protección contra fórmulas, y el esquema del query.
- **Integración (Supertest + PostgreSQL):** criterios 1–7 con un reloj fijo, una tienda con plan gratuito y otra con Plan Emprendedor, pedidos cancelados, de otra tienda y cerca de la medianoche.
- **En vivo:** los endpoints contra la API de desarrollo con la demo, el CSV abierto y revisado, y Swagger sin errores en la consola.

## Fuera de alcance
- La pantalla P7, la impresión a PDF y "Compartir resumen" por WhatsApp (3C-2).
- El cambio de plan, el upgrade y los vencimientos (4A-1); aquí solo se lee el plan de la tienda.
- Reportes de inventario, de clientes o de márgenes y costos (el ER no guarda costos).
- Generar PDF o XLSX en el servidor (D-14).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Reportes en dos iteraciones: **3C-1 API** (reportes y CSV) y **3C-2 pantalla** P7 (con impresión).
2. Venta = pedido no cancelado, por fecha de creación en la hora de Chile, igual que el Inicio.
3. Aplicar D-08 desde ya con `planes.reportes_avanzados`: el plan gratuito ve los 7 días básicos y lo avanzado bloqueado ("Disponible en el Plan Emprendedor"); la API responde 403. La demo pasa al Plan Emprendedor.
4. Rangos del Plan Emprendedor: rápidos (7 días, 30 días, este mes, mes anterior) y un rango propio de hasta 1 año.
5. "Compartir reporte" del mockup = compartir por WhatsApp un resumen en texto (período, total, pedidos, ticket promedio y más vendido), sin datos de clientes (se construye en 3C-2).

## Resultado
_Se completa al terminar la implementación._
