# Sprint 02 · Iteración 2A-2 — Pantalla del catálogo de productos (P4)
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #22 · **Rama:** `pedro/2a-2-pantalla-catalogo`, creada desde `main` después del merge de 2A-1 (PR #21)
**Referencias:** RB-01, RB-03, RB-07 · D-05, D-07 · mockup P4 (`cat_logo_de_productos.html`) · `LINEAR_ESTRUCTURA` [2A-1] · spec 2A-1 (API del catálogo) · spec 0D-1 (layout de tienda) · spec 1B-2 (formularios) · `.cursorrules` §4 (4 estados, accesibilidad)
---

## Objetivo
Que el emprendedor **administre su catálogo desde el celular**: encuentre un producto, vea cuáles tienen poco stock, agregue o corrija productos con su foto y categoría, y los oculte o elimine, sabiendo cuántos productos le quedan en su plan.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero buscar y filtrar mis productos y ver su estado de stock de un vistazo.
- **Como emprendedor/a**, quiero agregar un producto con foto desde el celular.
- **Como emprendedor/a**, quiero editar, ocultar o eliminar un producto sin perder mis ventas.
- **Como emprendedor/a**, quiero saber cuántos productos me quedan en el plan gratuito.

## Alcance
**Frontend** (feature nueva `src/features/catalog/`, con su API, consultas, componentes y páginas; reemplaza el placeholder `views/ProductosView.vue`).

1. **`/productos` (mockup P4)**:
   - Indicador "N de 100 productos usados" con barra de progreso accesible. Si el plan no tiene límite, solo "N productos".
   - Buscador "Buscar producto…" que busca solo mientras se escribe, con 300 ms de espera (decisión 5).
   - Filtros Todos, Disponible, Stock bajo, Agotado y Más vendidos: chips en móvil y tablet; lista lateral desde 1280 px, como el mockup.
   - Filtro por categoría (select con "Todas", cada categoría y "Sin categoría").
   - **Filtros, búsqueda y página en la URL** (`?buscar=&filtro=&categoria=&pagina=`): se pueden compartir y "Atrás" los recupera.
2. **Tarjetas** (decisión 6): mismas tarjetas del mockup en 2 columnas en móvil y 3 desde tablet. Cada una lleva:
   - la foto, o un ícono si no tiene;
   - el estado del stock (`StatusChip`, RB-03) con la cantidad cuando es "Stock bajo";
   - el nombre, el precio en formato chileno y la marca "Oculto" si no está publicado;
   - "Editar" y "Eliminar" con nombre accesible ("Editar Marraqueta").

   Paginación "Anterior / Siguiente" con "Página N de M" cuando hay más de 20.
3. **Cuatro estados:** cargando (esqueletos de tarjeta), vacío ("Todavía no tienes productos" con "Agregar producto"; con filtros, "No encontramos productos" con "Limpiar filtros"), error con "Reintentar" y datos.
4. **Agregar y editar en su propia página** (decisión 1):
   - **Rutas:** `/productos/nuevo` y `/productos/:id`, con "Volver a mis productos".
   - **Campos:** nombre, descripción, precio (CLP entero, RB-07), SKU, categoría, foto y "Mostrar en mi vitrina". Al crear también lleva stock inicial y stock mínimo; al editar el stock se muestra solo como lectura ("se ajusta en Inventario").
   - **Validación y errores:** se valida en el cliente; los errores de la API van en su campo (SKU repetido en `sku`), y los 409, de red o de servidor en un aviso. Al guardar vuelve a la lista con un aviso "Producto guardado".
   - **Producto inexistente:** un id que no existe o es de otra tienda muestra "No encontramos ese producto".
5. **Foto** (D-05; decisión 2):
   - **Elegir la foto:** "Subir foto" acepta JPG, PNG o WebP de hasta 5 MB. Se revisa en el navegador antes de subirla (mensaje legible si no cumple) y se muestra una vista previa.
   - **Subida:** al elegir el archivo se pide `POST /uploads/signature` y se sube directo a Cloudinary con la firma, con su vista previa y "Subiendo foto…" (el botón de guardar espera a que termine). Al guardar se envía la URL devuelta. La foto se puede quitar. *(Ajuste al implementar: subir al elegir da el aviso de inmediato, también el de fotos no disponibles.)*
   - **Sin Cloudinary configurado** (503): el campo muestra "Las fotos todavía no están disponibles" y el producto se puede guardar sin foto.
   - **Verificación real:** con la cuenta de Pedro, antes de la revisión manual.
6. **Categorías** (decisión 7):
   - En el formulario, un select con las categorías y "+ Nueva categoría", que abre un campo para crearla en el momento y la deja elegida.
   - "Administrar categorías" abre un diálogo con la lista (nombre y cantidad de productos) para renombrar y borrar. Borrar se confirma y avisa que los productos quedan sin categoría.
7. **Eliminar** (decisión 4): diálogo de confirmación con el nombre del producto. Si la API responde 409 (tiene ventas), el mismo diálogo lo explica y ofrece **"Ocultar de mi vitrina"** (`PATCH published: false`). Si ya está oculto, solo informa.
8. **Límite del plan** (RB-01; decisión 3):
   - **"Mejorar plan"** abre un aviso: "Pronto podrás cambiar a un plan con más productos".
   - **Al llegar al límite:** "Agregar producto" queda desactivado con la explicación visible, y `/productos/nuevo` muestra el mismo aviso en vez del formulario.
   - **409 del servidor:** también se muestra en el formulario.
9. **Botón "Agregar producto"**: fijo abajo a la derecha en móvil, sobre la barra inferior, y en el encabezado de la página desde tablet. El enlace provisional "Ver inventario" sigue disponible en la página hasta 2B-1.
10. **Caché** (TanStack Query): lista por parámetros, detalle, categorías; las mutaciones invalidan la lista, el detalle, las categorías y la tienda (`products.total`).

## Accesibilidad y diseño
- **WCAG 2.1 AA:** un `h1` (el del header), etiquetas visibles, objetivos táctiles ≥ 44 px y navegación completa con teclado. Los diálogos usan `<dialog>` nativo con foco atrapado, Escape para cerrar y foco de vuelta al botón que los abrió.
- **Anuncios:** los resultados ("12 productos") y el aviso "Producto guardado" se anuncian con `aria-live`.
- **Pruebas automáticas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo tokens del sistema de diseño: el ámbar de "Stock bajo" del mockup no es token (D-26), así que se usa `StatusChip`.

## Seguridad y privacidad
- La foto va directo del navegador a Cloudinary con la firma de corta vida; el secreto nunca llega al navegador. El servidor vuelve a verificar la URL (2A-1).
- Los nombres de producto se muestran como texto (sin `v-html`).

## Criterios de aceptación
1. La lista muestra las tarjetas con estado, precio y foto; buscar, filtrar por estado y por categoría, y paginar actualizan la URL, y al recargar o volver atrás se mantiene el resultado.
2. Los cuatro estados se ven: cargando, vacío (con y sin filtros), error con reintento y datos.
3. Se crea un producto con categoría nueva y aparece en la lista; se edita su precio y nombre; un precio con decimales o negativo se rechaza en el cliente (RB-07); un SKU repetido muestra el error en el campo.
4. Eliminar un producto sin ventas lo quita tras confirmar; uno con ventas ofrece "Ocultar de mi vitrina" y queda oculto.
5. Categorías: crear desde el formulario, renombrar y borrar desde "Administrar categorías".
6. En el límite del plan, "Agregar producto" queda desactivado con su explicación y "Mejorar plan" abre el aviso.
7. Foto: un archivo de más de 5 MB o de otro tipo se rechaza con un mensaje legible; sin Cloudinary se informa y se guarda sin foto; con Cloudinary (cuenta de Pedro) se sube, se ve en la tarjeta y al cambiarla se reemplaza.
8. **Calidad:** lint, typecheck, `check-tokens`, pruebas unitarias, build y E2E en verde, con consola limpia; axe sin violaciones a 1920, 1440 y 390 px; capturas en `docs/capturas/2A-2/`; CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):**
  - parámetros de la URL ↔ consulta;
  - validación del formulario;
  - revisión del archivo de foto (tipo y tamaño);
  - subida con firma (fetch simulado);
  - tarjeta, indicador del plan y diálogo de eliminar.
- **E2E (Playwright, API real):**
  - lista y filtros con la URL;
  - crear con categoría nueva, editar y eliminar;
  - "Ocultar" de un producto con ventas;
  - límite del plan;
  - foto rechazada en el cliente y fotos no disponibles (503);
  - capturas y axe a 3 anchos.
- **En vivo:** con la demo "Panadería Doña Rosa" en el servidor de desarrollo, incluida la subida real a Cloudinary.

## Fuera de alcance
- Inventario, ajustes de stock y movimientos (2B-1); planes y pago (4A-1); vitrina pública (3B-1); recorte o compresión de fotos; reordenar productos.

## Riesgos
- **Credenciales de Cloudinary:** si no llegan durante la iteración, se entrega con la subida verificada solo con pruebas y se deja anotado.
- **Imagen huérfana:** si se sube la foto pero falla el guardado, queda en Cloudinary (riesgo aceptado en 2A-1).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a · 6.a · 7.a**.
1. Formulario en su propia página (`/productos/nuevo`, `/productos/:id`).
2. Pedro crea la cuenta gratuita de Cloudinary y entrega las credenciales durante la iteración; la subida real se verifica antes de la revisión manual.
3. "Mejorar plan" visible, abre un aviso "Pronto…"; en el límite, "Agregar producto" desactivado con explicación.
4. Eliminar con confirmación; con ventas, el mismo diálogo ofrece "Ocultar de mi vitrina".
5. Búsqueda automática mientras se escribe (300 ms).
6. En computador, las mismas tarjetas del mockup en varias columnas.
7. Categorías elegidas o creadas en el formulario; "Administrar categorías" para renombrar y borrar.

## Resultado
Implementada en la rama `pedro/2a-2-pantalla-catalogo` (2026-12-18), revisada manualmente por Pedro (2026-12-18) y mergeada en `main` (PR #23). Pedro aprobó la revisión antes de la prueba real con Cloudinary, que queda para cuando entregue las credenciales.

**Frontend**
- Feature `src/features/catalog/`:
  - API tipada y consultas de TanStack Query, que mantienen la página anterior mientras llega la nueva.
  - Parámetros de la URL con lectura tolerante: un valor inválido vuelve al de por defecto.
  - Validación del formulario y subida de fotos.
  - Componentes: `PlanUsage`, `ProductFilters` (un solo juego de controles: chips en móvil y tablet, lista lateral desde 1280 px), `ProductCard`, `DeleteProductDialog`, `UpgradeDialog`, `CategoryField`, `CategoriesDialog` e `ImageField`.
  - Páginas `CatalogPage` y `ProductFormPage`, que reemplazan el placeholder `views/ProductosView.vue`.
- **Sistema de diseño:**
  - `AppDialog` (`<dialog>` nativo) y `TextareaField` nuevos.
  - `StatusChip` acepta `label` ("Disponible", "Stock bajo: 3").
  - `parseWholeNumber` pasa a `shared/lib/numbers.ts` y ahora rechaza `10.5`: el punto solo vale como separador de miles. Antes se leía 105; afecta también al paso 3 del onboarding, para mejor.
- **Rutas:**
  - `/productos/:id` solo acepta un UUID: otra dirección bajo `/productos` muestra la 404 de la app, como esperaba la prueba de 0D-1.
  - Productos queda marcado en la navegación también en el formulario.
- **Búsqueda:** reemplaza la entrada del historial en vez de apilar una por letra, así que "Atrás" vuelve al filtro anterior.
- **E2E:** `backend/scripts/e2e-users.ts` siembra dos cuentas del catálogo, una con un producto con ventas y otra con 100 productos; el resto de las pruebas crea su propia cuenta por la API.

**Verificación**
- Frontend:
  - lint (sin errores; los 5 warnings ya existían en `main`), typecheck, `check-tokens` y build limpios;
  - **244 pruebas unitarias**, 20 nuevas del catálogo;
  - E2E completa **68/68**, con 9 nuevas en `e2e/catalog.spec.ts`: criterios 1–8, con consola limpia y axe a 1920, 1440 y 390 px;
  - capturas en `docs/capturas/2A-2/` (lista, eliminar, sin resultados y errores del formulario).
- **`npm audit`:** 0 vulnerabilidades en producción (lo que revisa el CI). Las 5 moderadas de desarrollo (`@vue/test-utils` → `js-beautify` → `glob`/`minimatch`) ya estaban en `main` y su arreglo automático es un cambio rompedor; quedan anotadas.
- **En vivo con la demo "Panadería Doña Rosa"** (servidor de desarrollo): lista, "Más vendidos", edición y "Administrar categorías" sin errores ni warnings en la consola.
- **Pendiente:** la subida real a Cloudinary con la cuenta de Pedro (decisión 2). En las pruebas se verificó la firma, el rechazo en el navegador y el aviso sin Cloudinary configurado.
