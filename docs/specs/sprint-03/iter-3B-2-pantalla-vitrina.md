# Sprint 03 · Iteración 3B-2 — Pantalla de la vitrina pública
**Estado:** ✅ Spec aprobada (2026-12-20, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #36 · **Rama:** `pedro/3b-2-pantalla-vitrina`, creada desde `main` después del merge de 3B-1 (PR #35)
**Referencias:** D-09, D-21, RB-07, RB-08 · spec 3B-1 (API de la vitrina y decisiones 2 a 5) · spec 1B-2 (paletas y enlaces de la tienda) · spec 2C-1 (Inicio) · spec 3A-2 (patrones de pedido) · `.cursorrules` §4 (4 estados, accesibilidad)
---

## Objetivo
Que el cliente de una tienda **vea sus productos y haga un pedido desde el celular, sin crear una cuenta**, entrando por el enlace que el emprendedor comparte por WhatsApp. Y que el emprendedor tenga ese enlace a mano para compartirlo.

## Historias de usuario (por rol)
- **Como cliente de la tienda (anónimo)**, quiero ver los productos con su precio y foto, y saber cuáles están disponibles.
- **Como cliente**, quiero armar mi pedido, dejar mi nombre y celular, y recibir un código para avisarle a la tienda por WhatsApp.
- **Como emprendedor/a (`admin_tienda`)**, quiero ver, copiar y compartir el enlace de mi vitrina desde el Inicio.

## Alcance
**Frontend.** Se crea la feature `src/features/storefront/` (API, lógica pura, componentes y página). Usa la API pública de 3B-1, con `auth: false`: la vitrina nunca manda el token, aunque el visitante tenga sesión. El único cambio de backend es el celular del seed de la demo (decisión 5).

1. **Ruta pública `/t/:slug`** (`name: 'vitrina'`):
   - Sin sesión y sin los layouts de la app. Tiene su propio marco: enlace para saltar al contenido, cabecera de la tienda y un pie con "Política de privacidad" y "Hecho con DigitalizaTuPyme".
   - El título de la pestaña es el nombre de la tienda.
2. **Una sola página** (decisión 1):
   - **Cabecera de la tienda** (decisión 3):
     - fondo con el color primario de la tienda, o el de la marca si no eligió;
     - el texto se elige automáticamente, claro u oscuro, para que el contraste sea de al menos 4,5:1;
     - logo, o la inicial del nombre si no tiene logo; nombre (`h1`), rubro y descripción.
   - **Filtros por categoría:** "Todos" más las categorías que devuelve la API, como botones con `aria-pressed`. Se muestran solo si hay más de una categoría.
   - **Productos en cuadrícula:** 2 columnas en el celular, 3 en tablet y 4 en escritorio. Cada tarjeta tiene:
     - foto, o un ícono si no tiene;
     - nombre, descripción (hasta 2 líneas) y precio en CLP;
     - el botón "Agregar". Si el producto ya está en el pedido, el botón cambia por un contador con "−" y "+".
     - Un producto agotado muestra "Agotado" y no se puede agregar (decisión 2 de 3B-1).
3. **Barra fija "Ver pedido (N) · $total"**, abajo, visible cuando hay algo en el pedido. Abre el diálogo "Tu pedido":
   - **Líneas** con cantidad (−/+, de 1 a 99), subtotal y "Quitar", y el total en vivo.
   - **Formulario** (decisión 3 de 3B-1):
     - nombre y celular (prefijo +56) obligatorios, y correo opcional, validados con los mismos límites de la API;
     - los medios de pago de la tienda ("Pagas directamente a la tienda: Efectivo o Transferencia");
     - una nota de privacidad: "Usaremos tus datos solo para que {tienda} te contacte por este pedido", con enlace a la Política de privacidad, que se abre en otra pestaña;
     - el campo trampa `website`, escondido de las personas y de los lectores de pantalla, que no se alcanza con el teclado (decisión 4 de 3B-1).
   - **Errores de la API:**
     - **409** (stock): el mensaje aparece en su línea;
     - **422** en un producto: "Este producto ya no está disponible", en su línea y con "Quitar";
     - **422** en un campo: el mensaje aparece en ese campo;
     - **429:** "Hiciste varios pedidos seguidos. Espera un rato o escríbele a la tienda.";
     - **404:** la tienda ya no está disponible;
     - **error de red:** mensaje con "Reintentar".
4. **Carrito guardado en el navegador** (decisión 2):
   - Se guarda en `localStorage`, por tienda, con solo `{ productId, quantity }` y la fecha. Vence a los 7 días.
   - No se guardan los datos del cliente.
   - **Al cargar la vitrina se cruza con los productos actuales:** lo que ya no existe, se ocultó o se agotó se quita del pedido con un aviso ("Quitamos Sopaipillas de tu pedido: ya no está disponible."). Los precios son siempre los actuales.
   - **Al enviar con éxito**, el carrito se borra.
5. **Confirmación** (decisión 5 de 3B-1). Reemplaza al formulario dentro del diálogo:
   - "¡Pedido enviado!" con el código (#0294), el resumen de líneas y el total;
   - los medios de pago y "La tienda te contactará al 9 8765 4321";
   - **"Avisar a la tienda por WhatsApp"**: abre `wa.me` con el número de la tienda y el mensaje ya escrito ("Hola Panadería Doña Rosa, hice el pedido #0294 en tu vitrina: 6 Hallulla y 4 Marraqueta. Total: $13.200. Soy Camila Rojas."). Si la tienda no tiene número, el botón no aparece (decisión 5);
   - "Seguir viendo productos" cierra el diálogo.
6. **Cuatro estados:**
   - **cargando:** esqueletos de la cabecera y de la cuadrícula;
   - **error de red:** "Reintentar";
   - **tienda no encontrada (404):** "Tienda no encontrada: revisa el enlace o pídele uno nuevo a la tienda", con un enlace al inicio de DigitalizaTuPyme;
   - **sin productos publicados:** "Esta tienda todavía no tiene productos a la venta";
   - **con datos.**
7. **Tarjeta "Tu vitrina" en el Inicio** (decisión 4):
   - Reemplaza al botón "Compartir catálogo" de 2C-1. Aparece cuando el onboarding está completo.
   - Muestra el enlace `…/t/<slug>` y tres botones: "Ver mi vitrina" (otra pestaña), "Copiar enlace" (avisa "Enlace copiado") y "Compartir por WhatsApp".
   - Si no hay productos publicados, avisa: "Publica al menos un producto para que tus clientes lo vean en tu vitrina".
   - Si el navegador no permite copiar, el enlace queda seleccionado para copiarlo a mano.
8. **Seed de la demo** (decisión 5): la usuaria demo queda con el celular ficticio `+56 9 0000 0000`, que no pertenece a nadie. Así el botón de aviso funciona en la demo.

## Accesibilidad y diseño
- **WCAG 2.1 AA:**
  - un `h1` (el nombre de la tienda) y etiquetas visibles;
  - objetivos táctiles de al menos 44 px;
  - todo se puede usar con teclado;
  - contraste de la cabecera calculado (alcance 2).
- **Botones con nombre propio:** "Agregar Hallulla", "Quitar una Hallulla", "Agregar una Hallulla más", "Quitar Hallulla del pedido".
- **Avisos anunciados** con `aria-live`: "Agregaste Hallulla (2 en tu pedido)", los productos quitados al cargar y "Enlace copiado".
- **Diálogo:** `AppDialog`. Al confirmar, el foco va al título "¡Pedido enviado!".
- **La barra fija** no tapa el contenido: la página deja espacio abajo cuando la barra está visible.
- **Pruebas de diseño:** axe sin violaciones a 1920, 1440 y 390 px, sin scroll horizontal. Solo tokens: el color de la tienda es un dato y se aplica con `style`, nunca como color literal en el código.

## Seguridad y privacidad
- **Sin sesión:** la vitrina no envía el token ni la cookie de sesión, y no muestra datos internos (eso lo garantiza la API de 3B-1).
- **Datos del cliente (Ley 19.628, RB-08):**
  - se envían solo al confirmar el pedido;
  - no se guardan en el navegador ni se mandan a analítica;
  - la nota de privacidad enlaza a la Política de privacidad.
- **Texto e imágenes:** nombres, descripciones e imágenes se muestran como texto o como `img` con `alt`, sin `v-html`. El enlace de WhatsApp lleva solo dígitos.
- **El color de la tienda** se acepta solo si tiene el formato `#RRGGBB`; si no, se usa el de la marca.

## Criterios de aceptación
1. `/t/panaderia-dona-rosa` muestra, sin sesión, la cabecera de la tienda, los filtros por categoría y los productos publicados. Sopaipillas aparece como "Agotado" y no se puede agregar.
2. Agregar productos muestra la barra con la cantidad y el total. El diálogo permite cambiar cantidades y quitar líneas, y el total se recalcula.
3. Al recargar, el pedido sigue ahí. Un producto que se agotó o se ocultó mientras tanto se quita con un aviso.
4. Sin nombre o con un celular inválido, el formulario muestra el error en su campo y no envía. Un 409 de stock aparece en su línea.
5. Un pedido válido muestra la confirmación con el código, el resumen y "Avisar a la tienda por WhatsApp" con el mensaje ya escrito. El pedido aparece en Pedidos del emprendedor como Nuevo, con canal "Vitrina web", y el carrito queda vacío.
6. Una tienda inexistente o sin terminar el onboarding muestra "Tienda no encontrada".
7. El Inicio muestra "Tu vitrina" con el enlace; "Copiar enlace" lo copia y avisa, y "Ver mi vitrina" la abre.
8. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/3B-2/`;
   - CI en verde.

## Plan de pruebas
- **Unitarias:**
  - carrito: agregar, cambiar, quitar, límites, guardado, vencimiento y cruce con los productos actuales;
  - contraste de la cabecera;
  - total, mensaje y enlace de WhatsApp;
  - validación y mapeo de errores de la API;
  - componentes: tarjeta de producto y tarjeta "Tu vitrina".
- **Backend:** la prueba del seed comprueba el celular de la demo.
- **E2E** contra la API real, con una tienda creada en la prueba:
  - vitrina sin sesión, agotado, filtros, carrito persistente y producto que se agota mientras tanto;
  - errores del formulario, pedido enviado y visible en Pedidos;
  - tienda inexistente y "Tu vitrina" en el Inicio;
  - axe y capturas a 1920, 1440 y 390 px.
- **En vivo:** con la demo "Panadería Doña Rosa" en el servidor de desarrollo, sin errores ni warnings en la consola.

## Fuera de alcance
- Búsqueda de productos en la vitrina, ficha de producto en una página propia y variantes.
- Pagos en línea del pedido, seguimiento del pedido por el cliente y notificaciones automáticas.
- Código QR de la vitrina, dominio propio y metadatos para vistas previas de enlaces (Open Graph).

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-20 por Pedro San Martín en el chat ("si, apruebo tus recomendaciones"): **1.a · 2.a · 3.a · 4.a · 5.a**.
1. Todo en una página: cabecera, filtros, cuadrícula, barra fija "Ver pedido" y el pedido con su formulario y confirmación en un diálogo.
2. El carrito se guarda en el navegador por tienda hasta enviar el pedido. Lo que se agotó o se ocultó se quita con un aviso.
3. Los colores de la tienda se usan solo en la cabecera, con el color del texto elegido automáticamente para que se lea bien.
4. Tarjeta "Tu vitrina" en el Inicio con el enlace, "Ver mi vitrina", "Copiar enlace" y "Compartir por WhatsApp".
5. Celular ficticio en el seed de la demo; la pantalla oculta "Avisar a la tienda por WhatsApp" si la tienda no tiene número.

## Resultado
_Se completa al terminar la implementación._
