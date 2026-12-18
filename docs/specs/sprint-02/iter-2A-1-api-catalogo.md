# Sprint 02 · Iteración 2A-1 — API del catálogo de productos
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #20 · **Rama:** `pedro/2a-1-api-catalogo`, creada desde `main` después del merge de 1B-2 (PR #19)
**Referencias:** RB-01, RB-03, RB-07 · D-05, D-07 · mockup P4 (`cat_logo_de_productos.html`) · `LINEAR_ESTRUCTURA` [2A-1] · spec 1B-1 (alta mínima de productos) · STACK §7, §9 (Cloudinary) · `.cursorrules` §5, §8 · perfil API
---

## Objetivo
Que el emprendedor pueda **administrar su catálogo completo desde la API**: listar con búsqueda y filtros, crear, editar, ocultar y eliminar productos, ordenarlos en categorías y subir sus fotos a Cloudinary, sin pasar el límite de su plan. La pantalla P4 llega en 2A-2 (decisión 1).

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero encontrar rápido un producto por nombre o SKU y ver cuáles tienen poco stock o están agotados.
- **Como emprendedor/a**, quiero corregir el precio, la descripción o la foto de un producto, y ocultarlo de mi vitrina sin borrarlo.
- **Como emprendedor/a**, quiero agrupar mis productos en categorías.
- **Como emprendedor/a**, quiero saber cuántos productos me quedan en mi plan.

## Alcance
**Backend** (módulos `products`, `categories` y `uploads`, por capas). Todas las rutas exigen sesión y rol `admin_tienda`, y operan solo sobre la tienda del usuario: un id de otra tienda responde **404**, igual que uno inexistente. Sin tienda creada → 409 "Crea tu tienda antes de…".

1. **`GET /api/v1/products`** — query (en español, como la URL de la pantalla): `pagina` (≥ 1, por defecto 1), `buscar` (nombre o SKU, sin distinguir mayúsculas ni tildes), `filtro` (`todos` · `disponible` · `stock_bajo` · `agotado` · `mas_vendidos`) y `categoria` (id o `sin`). **20 por página** (decisión 5). Responde:
   - `items`: id, nombre, SKU, precio, imagen, publicado, categoría (`{ id, name }` o `null`), stock (`current`, `minimum`, `status`) y unidades vendidas en los últimos 30 días.
   - `pagination`: página, tamaño, total y total de páginas. Una página más allá del final responde la lista vacía.
   - `usage`: productos usados, límite del plan (`null` = sin límite) y nombre del plan ("24 de 100 productos usados").
   - **Estado del stock (RB-03):** `agotado` si `stock_actual = 0`; `stock_bajo` si `stock_actual <= stock_minimo`; si no, `disponible`.
   - **Más vendidos** (decisión 4): unidades de pedidos no cancelados de los últimos 30 días; solo productos con ventas, de más a menos vendido. El resto de los filtros ordena del más nuevo al más antiguo.
2. **`GET /api/v1/products/:id`** — detalle: lo de la lista más descripción, fechas y `hasSales` (para que la pantalla ofrezca ocultar en vez de eliminar).
3. **`POST /api/v1/products`** (amplía 1B-1): suma `description` (hasta 2.000 caracteres), `sku` (hasta 60, único por tienda) e `imageUrl` (alcance 8). Mantiene el límite del plan bajo bloqueo (RB-01) y el movimiento de stock inicial.
4. **`PATCH /api/v1/products/:id`** — edición parcial de nombre, descripción, precio (entero ≥ 0, RB-07), categoría, SKU, imagen (`null` la quita) y publicado. Al menos un campo. El stock y el mínimo se editan en inventario (2B-1).
5. **`DELETE /api/v1/products/:id`** (decisión 3) — sin ventas: borra el producto, su inventario, sus movimientos y su imagen (204). Con ventas: **409** "Este producto tiene ventas: ocúltalo de tu vitrina en vez de eliminarlo", para no perder el historial de pedidos ni los reportes.
6. **Categorías** (decisión 6): `GET /api/v1/categories` (con la cantidad de productos, por nombre), `POST` (nombre de 2 a 100 caracteres, único por tienda sin distinguir mayúsculas → 409 en `name`), `PATCH /:id` (renombrar) y `DELETE /:id` (204; sus productos quedan sin categoría).
7. **`POST /api/v1/uploads/signature`** (D-05) — firma de corta vida para subir directo a Cloudinary: `cloudName`, `apiKey`, `timestamp`, `signature`, `folder` (`digitalizatupyme/<id de la tienda>`), `allowedFormats` (`jpg,png,webp`), `maxBytes` (5 MB) y `uploadUrl`. La firma es SHA-1 de los parámetros ordenados más el secreto, que nunca sale del servidor. Sin Cloudinary configurado → **503** "Las fotos todavía no están disponibles".
8. **Registrar una imagen** (`imageUrl` en `POST` y `PATCH`): debe ser una URL de `res.cloudinary.com` de la nube configurada, **dentro de la carpeta de la propia tienda** y con formato JPG, PNG o WebP; si no, 422. Luego el servidor la consulta en Cloudinary (API de administración): si no existe, pesa más de 5 MB o su formato no está permitido → 422 con mensaje legible. Cloudinary sin respuesta → 503.
9. **Borrado de imágenes:** al reemplazar o quitar la imagen y al eliminar el producto, se borra la anterior en Cloudinary **después** de confirmar el cambio en la BD. Si Cloudinary falla, el cambio se mantiene y se registra en el log (warn, sin datos personales).
10. **Auditoría** (`.cursorrules` §8): `product.update` (valores anteriores y nuevos de los campos cambiados), `product.delete`, `category.create`, `category.update` y `category.delete`, con actor, tienda y correlation id.
11. **Configuración:** `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET` (las tres o ninguna; validadas al arrancar). Cliente propio con `fetch` y `node:crypto`, sin SDK nuevo. Las pruebas usan un doble de Cloudinary; la subida real se verifica en vivo en 2A-2 con las credenciales de Pedro (decisión 2).
12. **Swagger** con los endpoints nuevos y ampliados.

## Seguridad y privacidad
- Acceso a recursos ajenos (BOLA): productos y categorías siempre filtrados por la tienda de la sesión; prueba explícita con dos tiendas en cada endpoint con id.
- La firma de Cloudinary fija la carpeta de la tienda y los formatos; el servidor vuelve a verificar la carpeta, el formato y el tamaño al registrar la URL. El secreto de Cloudinary nunca se devuelve ni se registra en los logs.
- zod en cuerpo, parámetros y query (campos desconocidos se rechazan); montos y cantidades enteros (RB-07).

## Criterios de aceptación
1. `GET /products` pagina de a 20, busca por nombre o SKU, filtra por estado del stock y por categoría, y devuelve el uso del plan; "Más vendidos" ordena por unidades de los últimos 30 días sin contar pedidos cancelados.
2. Crear el producto 101 en el plan gratuito → 409 con el mensaje del límite (RB-01), también con altas en paralelo.
3. Precio negativo o con decimales → 422 (RB-07); SKU repetido en la tienda → 409 en `sku`; el mismo SKU en otra tienda es válido.
4. `PATCH` edita y audita solo los campos enviados; `DELETE` sin ventas borra producto, inventario y movimientos; con ventas → 409.
5. Categorías: crear, renombrar (duplicada → 409) y borrar dejando sus productos sin categoría.
6. La firma de subida es válida (SHA-1 verificable con el secreto de prueba) y fija la carpeta de la tienda; una imagen de otra carpeta, de otra nube, de más de 5 MB o de formato no permitido → 422; sin configuración → 503.
7. La imagen anterior se borra en Cloudinary al reemplazarla, quitarla o eliminar el producto; si Cloudinary falla, el cambio se mantiene.
8. Un usuario no puede leer, editar ni borrar productos o categorías de otra tienda (404); sin sesión 401; `admin_plataforma` 403.
9. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger con los endpoints; CI en verde; la suite E2E del frontend sigue en verde.

## Plan de pruebas
- **Unitarias:** estado del stock, firma de Cloudinary, validación de la URL de imagen, parámetros de la lista.
- **Integración (Supertest + PostgreSQL):** criterios 1–8 con un doble de Cloudinary, incluidas las carreras del límite del plan y "Más vendidos" con pedidos de distintas fechas y estados.
- **En vivo:** los endpoints contra la API de desarrollo con la demo "Panadería Doña Rosa" y Swagger en `/api/v1/docs/`.

## Fuera de alcance
- Pantalla P4 (2A-2), inventario, mínimos, movimientos y reposición (2B-1), planes y "Mejorar plan" (4A-1), vitrina pública (3B-1).

## Riesgos
- **Cloudinary sin cuenta todavía:** la API se prueba con un doble; la subida real se verifica en 2A-2 con las credenciales de Pedro.
- **Imagen huérfana:** si la foto se sube pero el producto no se guarda, queda en Cloudinary. Riesgo aceptado en el MVP (pocas imágenes, plan gratuito); se puede limpiar por carpeta.
- **Búsqueda sin tildes:** se resolvió sin extensión ni migración, con `translate(lower(...))` de PostgreSQL y la misma normalización en el servidor (ver Resultado).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín en el chat ("apruebo todo en a"): **1.a · 2.a · 3.a · 4.a · 5.a · 6.a**.
1. El catálogo se divide en **2A-1 API** y **2A-2 pantalla P4**.
2. Pedro crea una cuenta gratuita de Cloudinary y entrega las credenciales para su `.env` local; la API se construye y prueba sin depender de ella.
3. Un producto con ventas no se elimina (409: ocultarlo); sin ventas se borra con su inventario y su imagen. Sin migración.
4. "Más vendidos" incluido: unidades de los últimos 30 días, sin pedidos cancelados.
5. Paginación de 20 con `?pagina=N` en la URL.
6. Categorías creadas desde el formulario del producto, con listado simple para renombrar y borrar; sin pantalla aparte.

## Resultado
Implementada en la rama `pedro/2a-1-api-catalogo` (2026-12-17), revisada manualmente por Pedro (2026-12-17) y mergeada en `main` (PR #21).

**Backend**
- `modules/products`: lista en SQL con un subquery de unidades vendidas (pedidos no cancelados de los últimos 30 días), filtros de RB-03 sobre `stock_actual` y `stock_minimo`, búsqueda por nombre o SKU sin mayúsculas ni tildes (`translate(lower(...), 'áéíóúüñàèìòù', 'aeiouunaeiou')`, comodines de LIKE escapados) y conteo aparte para la paginación; detalle, alta ampliada, `PATCH` con auditoría solo de los campos que cambian y `DELETE` con bloqueo por ventas. La respuesta del alta conserva `categoryId` y `stock.current/minimum` que usa 1B-2.
- `modules/categories` (nombre único sin distinguir mayúsculas, también ante altas simultáneas por el índice único) y `modules/uploads` (firma).
- `shared/images`: cliente propio de Cloudinary (`fetch` + `node:crypto`, 10 s de timeout), validación de la URL (nube, carpeta de la tienda, formato, sin transformaciones ni query), verificación de tamaño y formato con la API de administración, y borrado posterior al commit con aviso en el log si falla. La firma se comprobó con el ejemplo de la documentación de Cloudinary.
- `createApp` recibe `images` (las pruebas inyectan un doble); `server.ts` lo arma desde las tres variables. Swagger con los 9 endpoints nuevos o ampliados.

**Verificación**
- Backend: lint, typecheck, build y `npm audit` (0 vulnerabilidades) limpios; **206 pruebas** (26 unitarias nuevas en `catalog-rules.test.ts` y 19 de integración en `catalog.test.ts`, criterios 1–8).
- Frontend: suite E2E completa **59/59** (el onboarding sigue creando su primer producto).
- En vivo contra la API de desarrollo con la demo "Panadería Doña Rosa": lista (6 productos, "6 de 100"), "Más vendidos" (Marraqueta 281, Hallulla 221…), stock bajo (Torta de chocolate 3/5), agotado (Sopaipillas), búsqueda, categorías con conteo, detalle con `hasSales`, 409 al borrar un producto con ventas, 503 en la firma sin Cloudinary, y alta, edición y borrado de un producto temporal. Swagger UI sin errores ni warnings en la consola.
- **Pendiente:** la subida real a Cloudinary se verifica en 2A-2 con las credenciales de Pedro (decisión 2).
