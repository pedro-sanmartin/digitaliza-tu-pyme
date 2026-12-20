# Sprint 03 · Iteración 3C-2 — Pantalla de reportes de ventas
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #40 · **Rama:** `pedro/3c-2-pantalla-reportes`, creada desde `main` después del merge de 3C-1 (PR #39)
**Referencias:** P7 (`docs/mockups/reportes_de_ventas.html`) · D-08 (qué incluye cada plan) · D-13 (gráficos propios) · D-14 (CSV e impresión) · spec 3C-1 (API de reportes) · spec 2C-1 (Inicio y gráfico semanal) · spec 2B-2 (descarga del CSV de inventario) · `.cursorrules` §4, §8
---

## Objetivo
Que el emprendedor **vea en una pantalla cuánto vendió, qué se vende más y por dónde le llegan los pedidos**, y pueda descargarlo, imprimirlo o compartir un resumen. Reemplaza la página provisoria de `/reportes` con la pantalla P7, sobre la API de 3C-1.

## Historias de usuario (por rol)
- **Como emprendedor/a con el plan gratuito**, quiero ver mis ventas de los últimos 7 días con un gráfico y mis productos más vendidos, y saber qué más obtendría con el Plan Emprendedor.
- **Como emprendedor/a con el Plan Emprendedor**, quiero elegir el período, compararlo con el anterior, ver mis canales y descargar las ventas en Excel.
- **Como cualquier emprendedor/a**, quiero imprimir el reporte o guardarlo en PDF, y mandarle un resumen a mi socio o contador por WhatsApp.

## Alcance
**Frontend** (feature nueva `reports`; la ruta `/reportes` ya existe en el menú).

1. **Selector de período** (decisión 1):
   - botones "7 días", "30 días", "Este mes", "Mes anterior" y "Personalizado", con `aria-pressed`;
   - "Personalizado" muestra dos campos de fecha ("Desde" y "Hasta", hasta hoy) y "Aplicar"; los errores de la API (422) se muestran en su campo;
   - **el período queda en la URL** (`?periodo=30d`, o `?periodo=personalizado&desde=AAAA-MM-DD&hasta=AAAA-MM-DD`), así se puede recargar o compartir; un valor inválido en la URL vuelve a "7 días";
   - debajo, el rango en palabras: "Del 14 al 20 de diciembre de 2026".
   - **Plan gratuito:** los períodos distintos de "7 días" llevan un candado y abren el aviso del plan (alcance 6) en vez de cambiar el período.
2. **Indicadores** (tarjetas `KpiCard`, como en el mockup):
   - **Ventas totales**, con la variación contra el período anterior (flecha y "vs. período anterior") en el Plan Emprendedor;
   - **Pedidos** (los no cancelados del período: la etiqueta es "Pedidos" y no "Pedidos completados", para no contradecir la regla de 3C-1);
   - **Ticket promedio** ("—" sin pedidos);
   - **Producto más vendido**, con sus unidades ("Sin ventas" si no hay).
3. **Gráfico de ventas** (decisión 2, D-13):
   - las barras del Inicio pasan a un componente compartido en `shared/ui` (`SalesBarChart`); el Inicio lo sigue usando sin cambios visibles;
   - etiquetas según el tramo: "Lun" (día, hasta 7), "14" (día, hasta 31), "7–13 dic" (semana) y "Nov" (mes); con muchos tramos se muestran etiquetas alternadas para que no se encimen;
   - la parte visual se oculta a los lectores de pantalla y una **tabla accesible** trae cada tramo con su monto y sus pedidos;
   - sin ventas: "Todavía no tienes ventas en este período."
4. **Productos más vendidos:** hasta 5, con su posición, nombre, unidades, monto y una barra proporcional (como el mockup). Sin ventas, un mensaje vacío.
5. **Ventas por canal** (Plan Emprendedor): una **dona SVG** con el porcentaje del canal principal al centro, y una leyenda en texto con cada canal (Tienda física, Vitrina web, WhatsApp), su porcentaje y su monto. La dona es decorativa (`aria-hidden`); la leyenda es la información.
6. **Lo bloqueado en el plan gratuito** (decisión 3, D-08):
   - la variación, la tarjeta de canales y "Descargar Excel" aparecen con un candado y el texto "Disponible en el Plan Emprendedor";
   - el botón "Conocer el plan" abre un aviso ("El Plan Emprendedor llega muy pronto"): qué incluye (períodos de hasta 1 año, comparación, canales y descarga en Excel) y que el cambio de plan estará disponible pronto (4A-1).
7. **Exportar, imprimir y compartir** (decisión 4):
   - **"Descargar Excel (CSV)"** (Plan Emprendedor): descarga el CSV del período con el token de la sesión, como el inventario (2B-2); avisa "Descargaste <archivo>." o el error;
   - **"Imprimir o guardar PDF"** (todos los planes): `window.print()` con estilos de impresión que dejan solo el reporte (sin navegación, botones ni barra inferior), con el nombre de la tienda y el período como encabezado;
   - **"Compartir resumen"** (todos los planes): abre WhatsApp (`wa.me/?text=`) con un texto sin datos de clientes, por ejemplo: "Resumen de ventas de Panadería Doña Rosa, del 14 al 20 de diciembre de 2026: $335.400 en 41 pedidos · ticket promedio $8.180 · más vendido: Marraqueta (100 unidades)."
   - La descarga, la impresión y el compartir que hoy están dispersos se agrupan en una sola barra de acciones, al final en móvil y arriba a la derecha en escritorio.
8. **Cuatro estados** (`.cursorrules` §4): cargando (esqueletos), error (`ErrorState` con reintentar), sin tienda (no aplica: la ruta ya exige tienda) y vacío (mensajes por sección, sin ocultar el selector).
9. **Datos frescos:** el reporte se vuelve a pedir al entrar a la pantalla, y crear o cambiar un pedido invalida los reportes igual que el Inicio.

**Backend**

10. **Auditoría de la exportación del inventario** (decisión 5, `.cursorrules` §8): `GET /inventory/export` registra `inventory.export` con el filtro aplicado y el número de filas, como `report.export` en 3C-1. Se agrega su prueba de integración.

## Accesibilidad y diseño
- **WCAG 2.1 AA:** el `h1` "Reportes" lo pone el header del shell (spec 0D-1); secciones con `h2` y `aria-labelledby`; objetivos táctiles de al menos 44 px; todo con teclado.
- **Gráficos:** la información nunca está solo en el color ni solo en el dibujo: tablas accesibles para las barras y leyenda en texto para la dona.
- **Candados:** el ícono es decorativo; el texto "Disponible en el Plan Emprendedor" está escrito, y los períodos bloqueados lo dicen en su nombre accesible ("30 días, disponible en el Plan Emprendedor").
- **Avisos** anunciados con `aria-live`: "Descargaste…", el error de descarga y el período aplicado.
- **Impresión:** el reporte impreso se lee en blanco y negro (montos en texto, no solo barras).
- **Pruebas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo tokens del tema; los colores de la dona salen de las clases del tema (sin colores literales).

## Seguridad y privacidad
- **El plan lo decide el servidor** (403 de 3C-1); la pantalla solo refleja `plan.advancedReports`. Una URL con un período bloqueado en el plan gratuito muestra 7 días y el aviso, nunca datos de otro período.
- **Sin datos de clientes** en la pantalla ni en el resumen compartido; el CSV (con nombres de clientes) solo se descarga con la sesión del emprendedor y queda auditado.
- **Descarga** con el cliente HTTP de la app (token en memoria, nunca en la URL).

## Criterios de aceptación
1. Con el Plan Emprendedor (la demo), `/reportes` muestra los 7 días: ventas con su variación, pedidos, ticket promedio, más vendido, el gráfico por día, los 5 más vendidos y la dona de canales. Las cifras coinciden con la API y con el Inicio.
2. Cada período cambia la URL y los datos; "Personalizado" aplica un rango válido y muestra en su campo el error de un rango inválido. La serie se agrupa por semana o mes en rangos largos. Recargar mantiene el período.
3. Con el plan gratuito, los períodos avanzados, la variación, los canales y "Descargar Excel" muestran el candado y "Conocer el plan" abre el aviso. Una URL con `?periodo=30d` muestra 7 días.
4. "Descargar Excel (CSV)" descarga `ventas-<slug>-<desde>-al-<hasta>.csv` y avisa. "Compartir resumen" abre WhatsApp con el texto del período, sin datos de clientes. "Imprimir o guardar PDF" imprime solo el reporte.
5. Sin ventas en el período, cada sección muestra su mensaje vacío; un error de la API muestra el estado de error con reintentar.
6. El Inicio sigue mostrando su gráfico de 7 días igual que antes, ahora con el componente compartido.
7. `GET /inventory/export` queda en la auditoría como `inventory.export`, sin datos personales.
8. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/3C-2/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias:**
  - período desde y hacia la URL (valores inválidos, plan gratuito), rango en palabras y etiquetas de los tramos;
  - texto del resumen y enlace de WhatsApp;
  - arcos de la dona y alto de las barras;
  - componentes: selector de período (candados), `SalesBarChart` (tabla accesible) y la dona con su leyenda.
- **Backend:** integración de la auditoría `inventory.export`.
- **E2E** contra la API real:
  - con una tienda nueva en el Plan Emprendedor (cambiada en la base de la prueba) y pedidos creados por la API: indicadores, períodos, personalizado con error, descarga del CSV, compartir y canales;
  - con una tienda nueva del plan gratuito: candados y aviso;
  - el Inicio sigue mostrando su gráfico;
  - axe y capturas a 1920, 1440 y 390 px (también la vista de impresión, con `emulateMedia('print')`).
- **En vivo:** con la demo en el servidor de desarrollo, sin errores ni warnings en la consola, e impresión revisada con la vista previa del navegador.

## Fuera de alcance
- El cambio de plan, el pago y los vencimientos (Sprint 4); el aviso solo informa.
- Generar PDF o XLSX en el servidor (D-14); reportes de inventario, clientes o márgenes.
- Gráficos interactivos (zoom, tooltips con detalle) o comparar dos períodos elegidos a mano.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Selector con botones de período (7 días, 30 días, Este mes, Mes anterior y Personalizado con dos fechas y "Aplicar"), guardado en la URL; candado en los períodos avanzados del plan gratuito.
2. Las barras del Inicio pasan a un componente compartido con etiquetas según el tramo; los canales van en una dona SVG con leyenda en texto; ambos con alternativa accesible.
3. En el plan gratuito, lo avanzado se muestra con candado y "Disponible en el Plan Emprendedor", con "Conocer el plan" que abre un aviso (el pago real llega en 4A-1).
4. "Descargar Excel (CSV)" solo en el Plan Emprendedor; "Imprimir o guardar PDF" (estilos de impresión) y "Compartir resumen por WhatsApp" para todos.
5. La auditoría de la exportación del inventario se corrige en esta iteración.

## Resultado
Implementada en la rama `pedro/3c-2-pantalla-reportes` (2026-12-20) y revisada manualmente por Pedro (2026-12-20). Mergeada en `main` (PR #41).

**Frontend**
- **Pantalla `/reportes`** (`features/reports`, mockup P7), sobre la API de 3C-1:
  - **Período (decisión 1):** botones 7 días, 30 días, Este mes, Mes anterior y Personalizado (Desde, Hasta y "Aplicar"), guardados en la URL (`?periodo=30d|este-mes|mes-anterior|personalizado&desde&hasta`). Recargar mantiene el período.
  - **Rango personalizado:** se valida en el navegador con las mismas reglas que la API (orden de las fechas, hasta 366 días, nada después de hoy) y el error aparece en su campo. Un rango inválido escrito a mano en la URL tampoco se pide a la API; un 422 del servidor también llega a su campo.
  - **Indicadores:** ventas con la variación contra el período anterior, pedidos, ticket promedio y producto más vendido.
  - **Gráfico, ranking y canales:** el gráfico va por día, semana o mes según el largo del período. Le siguen los 5 más vendidos, con barra proporcional, y "Ventas por canal" en una dona SVG con la leyenda en texto.
- **Componentes compartidos (decisión 2):**
  - `shared/ui/SalesBarChart.vue`: barras decorativas con una tabla accesible. Lo usan el Inicio y Reportes.
  - `shared/lib/charts.ts`: alto de las barras, etiquetas espaciadas y arcos de la dona.
  - `shared/lib/calendar.ts`: días y rangos en palabras ("Del 14 al 20 de diciembre de 2026").
  - `shared/lib/download.ts`: guarda un archivo descargado; lo usan el inventario y los reportes.
  - `WeekSalesChart` del Inicio quedó como una capa delgada sobre `SalesBarChart`.
- **Plan gratuito (decisión 3):**
  - **Candados:** los períodos avanzados, la comparación, los canales y "Descargar Excel" llevan candado, con un `aria-label` que dice "disponible en el Plan Emprendedor".
  - **Aviso:** los períodos bloqueados, "Conocer el plan" y el CSV bloqueado abren el aviso "El Plan Emprendedor llega muy pronto".
  - **URL de un período avanzado:** responde 403, la app vuelve a 7 días y explica por qué.
- **Acciones (decisión 4):**
  - "Descargar Excel (CSV)", con el token de la sesión y el nombre que da el servidor.
  - "Imprimir o guardar PDF": los estilos `print:` del shell y de la página dejan solo el encabezado de la tienda, el período y las tarjetas.
  - "Compartir resumen": enlace de WhatsApp con el período y las cifras, sin datos de clientes.
  - En escritorio las acciones van junto al rango y en móvil al final, a todo el ancho.
- **Caché:** crear o cambiar un pedido invalida también los reportes.
- `src/views/ReportesView.vue` (placeholder) se eliminó; la ruta usa `reportsRoutes`.

**Backend (decisión 5)**
- `GET /inventory/export` queda en la auditoría como `inventory.export`, con el filtro, la búsqueda y el número de filas, sin datos personales. La integración lo comprueba, y también que no se mezcle con otra tienda.
- `scripts/e2e-users.ts` suma el escenario `reportes`: una tienda completa en el Plan Emprendedor, rehecha sin pedidos en cada corrida, porque la API todavía no permite cambiar de plan (4A-1).

**Ajustes al implementar**
- **Diseño:**
  - las acciones de escritorio pasaron a una fila junto al rango, en vez de apilarse a la derecha;
  - los nombres del ranking se muestran completos, con unidades y monto en una segunda línea;
  - en la impresión, el gráfico ya no deja una columna vacía (`print:col-span-1`).
- **Accesibilidad:** el nombre de los períodos bloqueados pasó de un `span` sr-only a un `aria-label`, porque el `span` generaba "30 días , disponible…" con un espacio de más.
- **Entorno:** Vitest falla en todas las suites ("reading 'config'") si se lanza desde Git Bash; desde PowerShell pasa. No es un problema del código.

**Verificación**
- **Frontend:**
  - lint (solo los 5 avisos que ya existían en pruebas de `app/`), typecheck, build, `npm audit --omit=dev` (0 vulnerabilidades) y check-tokens limpios;
  - **386 pruebas:**
    - `reports.test.ts` (19): URL, rango, tendencia, etiquetas, resumen;
    - `reports-components.test.ts` (18): selector con candados, `SalesBarChart`, ranking, dona, acciones y la página (403, rango inválido, CSV, error);
    - `charts.test.ts` (6) y `calendar.test.ts` (5);
    - las del Inicio siguen pasando.
- **Backend:** lint, typecheck, build y audit limpios; **308 pruebas**.
- **E2E completa: 109/109**, con la consola limpia. `reports.spec.ts` (7):
  - **Plan Emprendedor:** pedidos de los tres canales (uno desde la vitrina). Indicadores $18.600, 3 pedidos y ticket de $6.200; canales iguales a la API (tienda física 65 %).
  - **Períodos:** se guardan en la URL y sobreviven a la recarga; el mes anterior muestra los mensajes vacíos. El personalizado muestra el error en su campo y agrupa por mes (201 días) y por semana (61 días).
  - **CSV y compartir:** el CSV trae 3 filas y su aviso; el resumen no incluye clientes.
  - **Plan gratuito:** candados y el aviso; `?periodo=30d` vuelve a 7 días.
  - **Impresión:** sin menú, encabezado, períodos ni acciones.
  - **axe y capturas:** sin violaciones a 1920, 1440 y 390 px. Las capturas están en `docs/capturas/3C-2/`.
- **En vivo** con la demo en el servidor de desarrollo:
  - **7 días:** $335.400, 41 pedidos, +39 %; canales 62/26/12. Coincide con 3C-1.
  - **Personalizado:** del 1 al 20 de diciembre, $798.900 en 104 pedidos; el CSV tiene BOM y 104 filas.
  - **Impresión y móvil:** vista de impresión y 390 px revisadas.
  - **Consola:** sin errores ni warnings.
