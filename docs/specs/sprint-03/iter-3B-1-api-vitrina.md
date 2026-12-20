# Sprint 03 · Iteración 3B-1 — API de la vitrina pública
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #34 · **Rama:** `pedro/3b-1-api-vitrina`, creada desde `main` después del merge de 3A-2 (PR #33)
**Referencias:** D-09, D-21, RB-04, RB-06, RB-07, RB-08 · spec 3A-1 (pedido manual y código correlativo) · spec 1B-1 (slug, WhatsApp y medios de pago) · STACK §7 (endpoints públicos) · `.cursorrules` §5, §8
---

## Objetivo
Que el cliente de una tienda **pueda ver sus productos y hacer un pedido sin crear una cuenta**, desde el enlace que el emprendedor comparte por WhatsApp (D-09). Esta iteración entrega la API pública; la pantalla `/t/:slug` llega en 3B-2 (decisión 1).

## Historias de usuario (por rol)
- **Como cliente de la tienda (anónimo)**, quiero ver los productos con su precio y saber cuáles están disponibles.
- **Como cliente**, quiero pedir varios productos dejando solo mi nombre y mi celular, y recibir un código para avisarle a la tienda.
- **Como emprendedor/a (`admin_tienda`)**, quiero que esos pedidos me lleguen a Pedidos como Nuevos, con canal web, y que nadie pueda llenarme la tienda de pedidos falsos.

## Alcance
**Backend** (módulo nuevo `storefront`, por capas). Sus dos rutas son **públicas**: no piden sesión y no leen la cookie ni el token. Son los endpoints "vitrina" que STACK §7 deja como anónimos.

1. **Tienda visible** (decisión 2): la tienda existe, está activa (`tiendas.activa`), terminó el onboarding (`estado_onboarding = 'completo'`) y su usuario está activo. Si no, **404 "Tienda no encontrada"**, sin decir por qué; es la misma respuesta que para un slug que no existe.
2. **`GET /api/v1/storefront/{slug}`** — la vitrina:
   - **`store`:**
     - nombre, slug y rubro (código y etiqueta);
     - descripción, logo y colores (pueden venir nulos);
     - WhatsApp (`+569XXXXXXXX`, para el aviso de la decisión 5);
     - medios de pago.
   - **`categories`:** solo las que tienen productos publicados, por nombre.
   - **`products`:**
     - solo los **publicados**, ordenados por nombre;
     - con id, nombre, descripción, precio en CLP, foto y categoría (id o `null`);
     - `available` (`true` si el stock es mayor a 0).
     - **No se expone el stock exacto** ni el SKU.
   - **El slug** se valida con el mismo formato que RB-06 (minúsculas, números y guiones, de 3 a 60 caracteres); uno mal formado → 404.
3. **`POST /api/v1/storefront/{slug}/orders`** — el pedido web (decisión 3):
   - **Cuerpo:**
     - `customerName`: de 2 a 140 caracteres;
     - `customerPhone`: **obligatorio**, celular chileno, se guarda como `+569XXXXXXXX`;
     - `customerEmail`: opcional;
     - `items`: de 1 a 30 líneas `{ productId, quantity }`, sin productos repetidos y con cantidades enteras de 1 a 1.000.000 (las mismas reglas del pedido manual);
     - `website`: el campo trampa de la decisión 4.
     - Cualquier otro campo se rechaza.
   - **Productos:** solo los **publicados** de esa tienda. Uno que no lo es (de otra tienda, despublicado o inexistente) → **422** en esa línea: "Este producto ya no está disponible."
   - **Stock:** control blando (D-21), como el pedido manual. Si una línea pide más de lo que hay → **409** que nombra el producto. No se reserva stock; se descuenta al despachar.
   - **Precios:** se copian del catálogo en ese momento (RB-07); el total lo calcula el servidor, nunca lo manda el cliente.
   - **El pedido** parte como `nuevo`, con canal `web` y el código correlativo de la tienda. Usa la misma función con bloqueo que el pedido manual (3A-1, decisión 4), así un pedido web y uno manual simultáneos no reciben el mismo número.
   - **Responde 201** con lo que necesita la confirmación (decisión 5):
     - código, fecha y nombre del cliente;
     - líneas con nombre, cantidad, precio y subtotal, y el total;
     - nombre y WhatsApp de la tienda y sus medios de pago.
     - **No devuelve el id del pedido**: el cliente no tiene cómo consultarlo después.
4. **Protección contra abuso** (decisión 4):
   - **Límite por IP** en el `POST`: **10 pedidos por hora**, con `express-rate-limit` y el mismo `429` de los otros límites. Se puede reemplazar en las pruebas, y `RATE_LIMIT_DISABLED` lo desactiva en la E2E, igual que los de auth. El `GET` usa el límite base.
   - **Campo trampa `website`:** la pantalla lo esconde de las personas. Si llega con texto → **400 "No pudimos registrar el pedido."** y no se crea nada.
5. **Auditoría** (`.cursorrules` §8): `order.create` con actor nulo (cliente anónimo) e igual contenido que el pedido manual: código, estado, canal `web`, total y número de líneas. **Sin el nombre, el teléfono ni el correo del cliente.** También lleva la tienda y el correlation id.
6. **Reutilización:** la creación del pedido (validar productos y stock, calcular el total, tomar el código y auditar) sale de `OrdersService.create` a una función del módulo `orders`. La usan el pedido manual y el web; el pedido manual no cambia su comportamiento.
7. **Swagger:** los 2 endpoints, marcados como públicos (sin `bearerAuth`), con sus esquemas.

## Seguridad y privacidad
- **Endpoints públicos acotados:**
  - solo leen tiendas visibles y productos publicados;
  - el `POST` solo crea pedidos `nuevo` con canal `web`, y no puede elegir el estado, el canal, los precios ni el total.
- **No se filtran datos internos:** nada de ids de usuario, correo del emprendedor, plan, stock exacto, SKU ni productos sin publicar. Una tienda oculta responde igual que una inexistente.
- **Validación:** zod en parámetros y cuerpo (campos desconocidos se rechazan); montos y cantidades enteros (RB-07).
- **Datos del cliente (Ley 19.628, RB-08):**
  - Se piden solo los necesarios para que la tienda lo contacte.
  - No se registran en los logs ni en la auditoría.
  - La nota de privacidad con el enlace a la página de Privacidad la muestra la pantalla (3B-2).
- **Abuso:** límite por IP y campo trampa (decisión 4). Sin captcha, porque no está en el stack.

## Criterios de aceptación
1. La vitrina de una tienda visible trae sus datos públicos, sus categorías con productos publicados y solo sus productos publicados, con `available`. No aparecen ni el stock exacto ni el SKU.
2. Una tienda inexistente, inactiva, con el onboarding a medias o con el usuario inactivo → 404 "Tienda no encontrada", igual en el `GET` y en el `POST`.
3. Un pedido web válido parte como `nuevo`, con canal `web`, los precios del catálogo, el total calculado y el código correlativo siguiente. Responde 201 con el resumen y los datos de contacto de la tienda, y aparece en la lista de pedidos del emprendedor.
4. Pedir un producto sin publicar, de otra tienda o inexistente → 422 en esa línea. Pedir más de lo que hay → 409 que nombra el producto. En ambos casos no se crea nada.
5. Sin celular, con un celular no válido o con campos de más → 422.
6. El campo trampa con texto → 400 y no se crea nada. Al superar los 10 pedidos por hora desde una IP → 429.
7. Un pedido web y uno manual simultáneos en la misma tienda reciben códigos distintos.
8. La auditoría registra `order.create` con actor nulo y canal `web`, sin datos del cliente.
9. **Calidad:** lint, typecheck, pruebas, build y `npm audit` limpios; Swagger; CI en verde; E2E del frontend en verde.

## Plan de pruebas
- **Unitarias:** esquema del cuerpo (celular obligatorio, campo trampa y campos de más) y formato del slug.
- **Integración (Supertest + PostgreSQL):** criterios 1–8, con un reloj fijo y un límite por IP bajo inyectado para el 429. Incluye que el pedido manual siga igual tras sacar la función común.
- **En vivo:** los endpoints contra la API de desarrollo con la demo "Panadería Doña Rosa" y Swagger, sin errores en la consola.

## Fuera de alcance
- La pantalla de la vitrina, el carrito, el formulario, la confirmación y el botón de WhatsApp (3B-2).
- El enlace "Ver mi vitrina" o "Compartir" desde la app del emprendedor (3B-2).
- Caché de la vitrina, búsqueda o filtros en el servidor, y paginación de productos: un plan gratuito tiene hasta 100.
- Notificaciones (correo o WhatsApp automático) al emprendedor o al cliente, pagos en línea del pedido y seguimiento del pedido por el cliente.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Vitrina en dos iteraciones: **3B-1 API** (módulo `storefront`) y **3B-2 pantalla** (vitrina, carrito, formulario y confirmación).
2. Solo se muestran tiendas activas con el onboarding completo y sus productos publicados. Los agotados aparecen como "Agotado" y no se pueden agregar; una tienda que no existe o no está lista muestra "Tienda no encontrada".
3. Nombre y celular obligatorios y correo opcional, con una nota de privacidad (Ley 19.628) que enlaza a Privacidad. El stock se revisa al crear el pedido pero no se reserva (D-21).
4. Límite de pedidos por IP con `express-rate-limit` y campo trampa oculto para bots; sin captcha.
5. Después de pedir, una confirmación con el código, el resumen, los medios de pago y un botón "Avisar a la tienda por WhatsApp" con el mensaje ya escrito.

## Resultado
Implementada en la rama `pedro/3b-1-api-vitrina` (2026-12-20) y revisada manualmente por Pedro (2026-12-20). Mergeada en `main` (PR #35).

**Backend**
- **Módulo `storefront`** (rutas → servicio → repositorio), montado en `/api/v1/storefront` sin `requireAuth`:
  - **Tienda visible:** se busca con un solo `findFirst` (activa, `estado_onboarding = 'completo'` y usuario activo). Un slug que no cumple el formato de RB-06 responde el mismo 404.
  - **Vitrina:** las categorías salen con `EXISTS` sobre los productos publicados; los productos traen `available` calculado en SQL (`stock_actual > 0`), así el stock exacto nunca sale de la base.
  - **Pedido web:**
    - primero resuelve la tienda (404 aunque el cuerpo venga mal);
    - luego revisa el campo trampa (400);
    - después valida el cuerpo con zod y crea el pedido.
    - La respuesta no lleva el id del pedido.
  - **Límite:** `baseRateLimit` propio en el `POST` (10 por hora por IP), configurable con `storefrontOrderRateLimit` y desactivado con `RATE_LIMIT_DISABLED` en la E2E.
- **Función común `placeOrder`** (`orders/place-order.ts`):
  - valida los productos (con `onlyPublished` para la vitrina) y el stock;
  - calcula el total, toma el código con la tienda bloqueada y audita sin datos del cliente.
  - `OrdersService.create` la usa sin cambiar su comportamiento: las 11 pruebas de 3A-1 siguen pasando.
- **Esquemas compartidos:** `orders.schemas.ts` exporta `OrderItemsSchema`, `CustomerNameSchema` y `CustomerEmailSchema`. La vitrina usa sus propios mensajes en segunda persona ("Ingresa tu nombre.", "Ingresa tu celular.").
- **Swagger:** etiqueta `storefront` con los 2 endpoints, `security: []` y los esquemas `Storefront`, `StorefrontOrderBody` y `StorefrontOrder`.
- **Documentación:** STACK §7 lista los dos endpoints públicos con su justificación; README con la línea de 3B-1.
- **Ajuste al implementar:** en la prueba en vivo, un `POST` a un slug inexistente con el cuerpo vacío respondía 422. Ahora la tienda se resuelve antes de validar el cuerpo, como pide el criterio 2.

**Verificación**
- **Backend:**
  - Lint, typecheck, build y `npm audit --omit=dev` (0 vulnerabilidades) limpios; revisé el código de salida de cada uno.
  - **289 pruebas:**
    - 6 unitarias nuevas en `storefront-rules.test.ts`: cuerpo, celular obligatorio, campos de más, trampa vacía, líneas y slug;
    - 8 de integración en `storefront.test.ts`: criterios 1–8, con cuatro pedidos simultáneos (2 web y 2 manuales → #0001 a #0004) y un límite de 2 por hora inyectado para el 429;
    - la prueba del OpenAPI incluye las rutas nuevas y comprueba que no piden `bearerAuth`.
  - La tienda de prueba se llama "Panadería La Espiga" para no ocupar el slug de la demo en la base de pruebas, que comparte con la E2E.
- **Frontend:** sin cambios; la suite E2E completa pasó **94/94**.
- **En vivo** contra la API de desarrollo con la demo "Panadería Doña Rosa":
  - **Vitrina:** 3 categorías y 6 productos publicados, con Sopaipillas como agotado.
  - **Rechazos esperados:**
    - pedir Sopaipillas → 409 "Sopaipillas está agotado; el pedido lleva 2.";
    - con el campo trampa → 400;
    - sin celular → 422;
    - un slug inexistente o mal formado → 404.
  - **Pedido real:** se creó el **#0294** (Camila Rojas: 6 Hallulla y 4 Marraqueta, $13.200), que aparece en Pedidos como "Vitrina web".
  - **Swagger UI:** muestra la sección `storefront` sin errores ni warnings en la consola.
- **Para 3B-2:** el usuario de la demo no tiene celular guardado (`whatsapp: null`), así que el botón "Avisar a la tienda por WhatsApp" no tendría número. La pantalla debe ocultar el botón cuando falta el número, y el seed de la demo debería cargarlo.
