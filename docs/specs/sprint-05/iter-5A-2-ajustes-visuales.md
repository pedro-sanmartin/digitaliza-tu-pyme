# Sprint 05 · Iteración 5A-2 — Ajustes visuales antes de publicar
**Estado:** ✅ Implementada (2026-12-21) · Mergeada en `main` (PR #53) · spec aprobada como marco (2026-12-21, Pedro San Martín) · cada ajuste se aprobó en el chat y se anotó abajo · **Issue:** #52 · **Rama:** `pedro/5a-2-ajustes-visuales`, creada desde `main` después del merge de 5A-1 (PR #51)
**Referencias:** `docs/design-system/digitalizatupyme_design_system.md` y tokens · `.cursorrules` §4 (accesibilidad) · `docs/QA_MVP.md` (metas que no deben empeorar)
---

## Objetivo
Pulir el aspecto y la experiencia del MVP antes de publicarlo (5B-1). Pedro indica los cambios uno a uno en el chat y todos van en esta misma rama y un solo PR.

## Cómo se trabaja
1. Pedro describe el cambio (texto o captura).
2. Si hay alternativas, se proponen en el chat con una opción recomendada; lo aprobado se anota en "Ajustes" con su fecha.
3. Se implementa en un commit propio (`#52 · [5A-2] …`) y se verifica en vivo con Playwright.
4. Al cerrar la lista: verificación completa, capturas antes y después, guía de revisión y, tras la revisión manual de Pedro, push y PR.

## Reglas que se mantienen
- Solo tokens del sistema de diseño (`check-tokens`: 0 colores sueltos); sin tecnologías fuera del STACK.
- Accesibilidad WCAG 2.1 AA: axe sin violaciones y sin scroll horizontal a 1920, 1440 y 390 px.
- Las metas de `docs/QA_MVP.md` no empeoran (Lighthouse > 90 y accesibilidad > 95, bundle < 200 KB gz, cobertura del frontend ≥ 75 %).

## Ajustes
| # | Pantalla | Cambio aprobado | Fecha | Estado |
|---|---|---|---|---|
| 1 | Panel de la tienda y bandeja de soporte (escritorio) | Quitar el contenedor centrado de 1152 px (`max-w-6xl`): el header y el contenido usan todo el ancho disponible con solo el margen lateral (32 px), para aprovechar el espacio y que el scroll general aparezca solo cuando sea necesario. La landing, las páginas legales y la vitrina mantienen su ancho centrado. Se actualiza el sistema de diseño. | 2026-12-21 | ✅ |
| 2 | Inicio (escritorio) | Aprovechar el espacio vacío y quitar el scroll general: los accesos rápidos pasan a la derecha del saludo; ventas de la semana, últimos pedidos y "Tu vitrina" van en una sola fila (12 columnas: 4 + 4 + 4 desde 1280 px y 6 + 3 + 3 desde 1536 px), con menos espacio entre bloques en escritorio. Entre 1024 y 1279 px el gráfico va a todo el ancho y debajo los pedidos junto a la vitrina. "Tu vitrina" se adapta al ancho de su columna (container queries de Tailwind): en angosto oculta el ícono y los botones van a todo el ancho. Sin scroll general a 1920 × 945 ni a 1440 × 900; el orden del teclado sigue el visual. | 2026-12-21 | ✅ |
| 3 | Productos (escritorio) y fotos en todas las vistas | Quitar el scroll general innecesario: desde 1280 px el uso del plan va sobre los filtros (columna de 3/12) y el buscador sobre el listado (9/12), con menos espacio entre bloques; sin scroll a 1920 × 945 ni a 1440 × 900 con los 6 productos de la demo (con más productos aparece solo cuando hace falta). Fotos: la demo trae ilustraciones propias (SVG en `frontend/public/demo/`) para sus 6 productos y el logo de la tienda; las carga el seed y se ven en Productos, Inventario y la vitrina. Un producto sin foto muestra un recuadro con degradado de marca y su inicial (`ProductPlaceholder`, compartido) en lugar del ícono de "sin imagen"; conserva "Sin foto" para lectores de pantalla, salvo en la miniatura decorativa de Inventario. Editar un producto sin cambiar su foto ya no la vuelve a validar contra Cloudinary (así se pueden editar los productos de la demo). | 2026-12-21 | ✅ |
| 4 | Inventario, Inicio y Mi cuenta (escritorio) | **Inventario:** se mantiene el diseño original (Pedro descartó la versión a dos columnas); desde tablet "Agregar producto" sube a la fila de los filtros, a la derecha sobre la tabla, y se reduce el espacio entre bloques en escritorio. Sin scroll general a 1905 × 935 y 1670 × 945 (a 1440 × 900 quedan 30 px porque las 6 filas no caben). La tabla no parte los títulos ni "Reponer urgente" y el producto toma el espacio libre. En el celular las acciones siguen al final. **Inicio:** la encuesta NPS ya no ocupa una fila (empujaba todo y dejaba el Inicio desarmado): en escritorio flota abajo a la derecha (384 px) hasta responderla o elegir "Ahora no", y el "¿Por qué?" aparece al elegir un puntaje; en el celular sigue en la página, al final. Al agradecer se puede cerrar. Ventas, pedidos y vitrina van en tercios iguales en todo escritorio (con 6 + 3 + 3 los pedidos quedaban angostos a 1670 px). **Mi cuenta:** deja el ancho de 672 px y usa dos columnas parejas desde 1280 px (tus datos, tienda y plan; soporte, privacidad y sesión), mismo orden de lectura. | 2026-12-21 | ✅ |
| 5 | Inicio (escritorio) | Usar todo el alto disponible: el contenido del panel ocupa al menos el alto de la pantalla y, desde 1280 px, la fila de ventas, pedidos y vitrina se estira hasta abajo; el gráfico crece, los 5 pedidos se reparten el alto y en "Tu vitrina" el enlace y los botones bajan al pie. Más aire entre bloques desde 1536 px (24 px). Sin scroll general a 1905 × 935 ni a 1440 × 900; las demás pantallas no cambian. | 2026-12-21 | ✅ |

## Criterios de aceptación
1. Cada ajuste de la tabla implementado tal como se aprobó.
2. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y audit limpios;
   - E2E en verde con la consola limpia y axe a 1920, 1440 y 390 px;
   - capturas de antes y después en `docs/capturas/5A-2/`;
   - verificación en vivo sin errores ni warnings;
   - CI en verde.

## Resultado
Lista cerrada por Pedro el 2026-12-21 con 5 ajustes (el 4 con una corrección: Inventario volvió a su diseño original y solo subió "Agregar producto").

**Verificación (2026-12-21):**
- **Frontend:**
  - lint 0 errores (5 avisos previos) y `check-tokens` 0 colores sueltos;
  - typecheck y build limpios;
  - 457 pruebas, 76,5 % de líneas;
  - carga inicial de 87,2 KB gz;
  - `npm audit` 0 vulnerabilidades;
  - Lighthouse móvil: rendimiento 100 en landing, login y vitrina, y accesibilidad 96 / 96 / 100 (igual que 5A-1).
- **Backend:**
  - lint, typecheck y build limpios;
  - 517 pruebas, 95,7 % de líneas;
  - `npm audit` 0 vulnerabilidades.
- **E2E:** 142 en verde, con la consola limpia y axe a 1920, 1440 y 390 px.
- **En vivo, sin scroll general:**
  - a 1905 × 935: Inicio, Productos, Inventario y vitrina;
  - a 1440 × 900: Inicio y Productos (Inventario deja 30 px porque sus 6 filas no caben).
- **En vivo, con scroll que sí hace falta:** Pedidos, Reportes y Mi cuenta, porque su contenido es más alto que la pantalla.

**Capturas** en `docs/capturas/5A-2/`:
- `antes-*`: las capturas que envió Pedro desde `main` al empezar;
- `despues-*`: tomadas a 1905 × 935 con la demo.

**Nota para la demo:** las fotos de los 6 productos y el logo de Doña Rosa son ilustraciones propias en SVG (`frontend/public/demo/`), cargadas por el seed. Para verlas en una base ya creada hay que volver a correr `npm run db:seed`.
