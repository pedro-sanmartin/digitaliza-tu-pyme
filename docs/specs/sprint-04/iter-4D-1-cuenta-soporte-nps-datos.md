# Sprint 04 · Iteración 4D-1 — Mi cuenta: editar datos, soporte, encuesta NPS y mis datos
**Estado:** ✅ Spec aprobada (2026-12-21, Pedro San Martín; decisiones aprobadas en el chat antes de escribirla) · **Issue:** #48 · **Rama:** `pedro/4d-1-cuenta-soporte-nps`, creada desde `main` después del merge de 4C-1 (PR #47)
**Referencias:** D-10 (bandeja mínima de soporte para `admin_plataforma`) · D-17 (avisos solo dentro de la app) · D-18 (`/cuenta`) · RB-08 y Ley 19.628 (derechos sobre los datos personales) · KPI de satisfacción (NPS) del entregable · `.cursorrules` §8 (auditoría)
**Criterio de trabajo (Pedro, 2026-12-21):** todo automatizado y basta con una demo funcional.
---

## Objetivo
Completar "Mi cuenta":
- el emprendedor edita sus datos y los de su tienda;
- pide ayuda con un ticket y ve la respuesta;
- responde una encuesta NPS corta;
- descarga o elimina sus datos.

Además, el equipo de la plataforma tiene una **bandeja de soporte** con el resumen del NPS.

## Historias de usuario (por rol)
- **Como emprendedor/a**, quiero corregir el nombre de mi tienda, el rubro, el WhatsApp o los medios de pago sin repetir el onboarding.
- **Como emprendedor/a**, quiero pedir ayuda desde la app y ver la respuesta ahí mismo.
- **Como emprendedor/a**, quiero descargar todos mis datos o eliminar mi cuenta (Ley 19.628).
- **Como equipo de soporte (`admin_plataforma`)**, quiero ver los tickets abiertos, responderlos, cambiarles el estado y ver cómo va el NPS.

## Alcance
**Backend**
1. **Editar datos:**
   - `PATCH /api/v1/account/me` `{ name }`: actualiza el nombre del usuario;
   - `PATCH /api/v1/stores/me` `{ name, category, whatsapp, paymentMethods }`: actualiza la tienda con las mismas validaciones del onboarding. El slug no cambia (RB-06).
   - Las dos ediciones quedan en la auditoría (`user.update`, `store.update`).
2. **Soporte (módulo `support`):**
   - **Migración de `tickets_soporte`:** columnas `respuesta`, `respondido_en`, `respondido_por` (FK `usuarios`) y `actualizado_en`.
   - **Checks:** estado `abierto`, `en_curso` o `resuelto`; categoría `cuenta`, `pagos`, `catalogo`, `pedidos` u `otro`; largo del asunto.
   - **Emprendedor** (`admin_tienda`):
     - `POST /api/v1/support/tickets` `{ subject, category, description }`. Hasta 5 tickets abiertos a la vez; si hay más, 409.
     - `GET /api/v1/support/tickets`: los suyos, del más nuevo al más antiguo, con su respuesta.
   - **Bandeja** (`admin_plataforma`):
     - `GET /api/v1/admin/support/tickets?estado=abierto|en_curso|resuelto|todos` (por defecto `abierto`): trae la tienda y el correo de contacto, y los contadores por estado;
     - `PATCH /api/v1/admin/support/tickets/{id}` `{ status, reply? }`. Marcar `resuelto` exige una respuesta.
   - Todo cambio queda auditado.
3. **Encuesta NPS (módulo `support`):**
   - **Migración:** check `puntaje` entre 0 y 10 y comentario de 500 caracteres como máximo.
   - `GET /api/v1/nps/me` → `{ due }`. Es `true` cuando la tienda tiene 7 días o más y no respondió en los últimos 90 días.
   - `POST /api/v1/nps` `{ score, comment? }`. Si no corresponde responder, 409.
   - `GET /api/v1/admin/nps` (`admin_plataforma`): respuestas de los últimos 90 días, promotores, pasivos, detractores, el NPS (−100 a 100) y los últimos 10 comentarios.
4. **Mis datos (Ley 19.628):**
   - `GET /api/v1/account/export`: un JSON descargable con:
     - usuario (sin contraseña), tienda, categorías, productos e inventario;
     - pedidos con su detalle y los datos de sus clientes;
     - suscripciones, pagos, tickets y encuestas.

     Queda en la auditoría (`account.export`).
   - `DELETE /api/v1/account/me` `{ password, confirmation: "ELIMINAR" }` hace todo en una transacción:
     - **cuenta:** nombre y correo anonimizados, sin teléfono, contraseña inutilizable y la cuenta inactiva;
     - **sesiones:** se borran todas;
     - **tienda:** inactiva y anonimizada (nombre, slug `eliminada-…`, descripción y logo), con los productos despublicados;
     - **pedidos:** los datos del cliente quedan como "Cliente eliminado";
     - **tickets y encuestas** del usuario: se borran;
     - **lo que se conserva:** ventas, pagos y suscripciones, sin datos personales, para la contabilidad;
     - **cierre:** responde 204 y borra la cookie de sesión.
   - Contraseña incorrecta: 401. La cuenta demo de María no se puede eliminar: 409. Queda en la auditoría (`account.delete`, sin datos personales).
5. **Cuenta de soporte de la demo:** el seed crea `soporte@digitalizatupyme.example` (rol `admin_plataforma`) y algunos tickets de ejemplo de la tienda demo.
6. **Swagger:** todos los endpoints nuevos.

**Frontend**
7. **`/cuenta`:**
   - **"Tus datos"** editable (nombre).
   - **"Tu tienda"** editable: nombre, rubro, WhatsApp y medios de pago, con el enlace de la vitrina. Reemplaza "Pronto podrás editar…".
   - **"Soporte":** formulario "Pedir ayuda" y la lista de tickets con su estado y la respuesta.
   - **"Privacidad y datos":** "Descargar mis datos" y "Eliminar mi cuenta". Eliminar abre un diálogo que pide la contraseña y escribir ELIMINAR; al terminar lleva a la landing con el aviso "Tu cuenta fue eliminada".
8. **Encuesta NPS en el Inicio:**
   - una tarjeta "¿Qué tan probable es que recomiendes DigitalizaTuPyme a otro emprendedor?" con 0 a 10 y un comentario opcional;
   - "Ahora no" la oculta 30 días en ese navegador;
   - al enviarla muestra "¡Gracias!".
9. **Bandeja de soporte (`/admin/soporte`, rol `admin_plataforma`):**
   - layout propio, simple, con "Cerrar sesión";
   - el resumen del NPS;
   - filtro por estado en la URL y la lista de tickets;
   - un diálogo para responder y cambiar el estado.
   - Al iniciar sesión, `admin_plataforma` llega a esta pantalla.

## Seguridad y privacidad
- Cada emprendedor ve y edita solo lo suyo. La bandeja y el resumen del NPS exigen `admin_plataforma`, y `admin_tienda` recibe 403.
- Eliminar la cuenta pide la contraseña y una confirmación escrita, y no deja datos personales.
- La exportación solo incluye datos de la propia tienda, no lleva el hash de la contraseña y se descarga con `Cache-Control: no-store`.
- El texto de los tickets se muestra como texto, nunca como HTML.

## Criterios de aceptación
1. El emprendedor edita su nombre y los datos de su tienda con validación y auditoría.
2. Crea tickets, ve sus estados y respuestas, y no ve tickets ajenos. La bandeja lista, filtra, responde y resuelve.
3. La encuesta NPS aparece solo cuando corresponde, guarda una respuesta válida y el resumen calcula bien el NPS.
4. "Descargar mis datos" entrega el JSON completo. "Eliminar mi cuenta" anonimiza todo lo personal, cierra la sesión y protege la cuenta demo.
5. **Calidad:**
   - frontend y backend con lint, typecheck, pruebas, build y `npm audit --omit=dev` limpios;
   - E2E en verde, con la consola limpia;
   - axe sin violaciones a 1920, 1440 y 390 px;
   - capturas en `docs/capturas/4D-1/`;
   - verificación en vivo con Playwright sin errores ni warnings;
   - CI en verde.

## Plan de pruebas
- **Unitarias (backend):** cálculo del NPS y cuándo corresponde la encuesta.
- **Integración (backend), contra PostgreSQL:**
  - edición: validación, auditoría y aislamiento;
  - tickets: crear, límite, lista propia, bandeja con filtro y contadores, responder y resolver, 403 por rol;
  - NPS: `due`, guardar, 409 y resumen;
  - exportación: contenido y que no lleve el hash;
  - eliminación: anonimiza, borra sesiones y la vitrina responde 404; contraseña incorrecta, cuenta demo, y que el correo quede libre para registrarse otra vez;
  - migración y OpenAPI.
- **Unitarias (frontend):** formularios de edición, soporte, encuesta y diálogo de eliminar.
- **E2E:**
  - editar la tienda;
  - crear un ticket, responderlo desde la bandeja y verlo respondido;
  - responder la encuesta;
  - descargar y eliminar una cuenta;
  - axe y capturas a 1920, 1440 y 390 px.

## Fuera de alcance
- Cambiar el correo o la contraseña desde la app, y la recuperación de contraseña.
- Avisos por correo de tickets (D-17: solo dentro de la app).
- Adjuntos en tickets y conversación con varios mensajes: hay una sola respuesta por ticket.
- Gestión de usuarios `admin_plataforma` desde la app: se crean con el seed.

## Decisiones tomadas al aprobar
1. Editar los datos del usuario y de la tienda en `/cuenta`, sin cambiar el slug.
2. Tickets con una respuesta visible en la app y bandeja para `admin_plataforma`; la demo trae una cuenta de soporte.
3. NPS de 0 a 10 con comentario opcional, después de 7 días de uso y como máximo una vez cada 90 días.
4. Descargar los datos en JSON y eliminar la cuenta anonimizando lo personal y conservando las ventas sin nombres.
5. **Plan:** 5B-1 y 5C-1 se juntan en una sola iteración, "Demo lista para publicar y con datos".

## Resultado
Implementada en la rama `pedro/4d-1-cuenta-soporte-nps` (2026-12-21) y revisada por Pedro (2026-12-21). Mergeada en `main` (PR #49).

**Backend**
- **Migración `20261221180000_soporte_nps`:**
  - en `tickets_soporte`, las columnas `respuesta`, `respondido_en`, `respondido_por` (FK a `usuarios`, `SET NULL`) y `actualizado_en`, con índices `(estado, creado_en)` y `(respondido_por)`;
  - checks de estado, categoría, largo del asunto, la descripción y la respuesta, y "resuelto exige respuesta";
  - en `encuestas_nps`, el check del comentario (≤ 500) y el índice `(tienda_id, creado_en)`. El check del puntaje 0–10 ya existía desde init (`encuestas_puntaje_chk`) y no se duplicó.
- **Editar:** `PATCH /api/v1/account/me` y `PATCH /api/v1/stores/me` (sin slug), auditados como `user.update` y `store.update` con el valor anterior y el nuevo.
- **Soporte** (`modules/support`):
  - el emprendedor crea y lista sus tickets; hay 409 desde 5 abiertos (con bloqueo de la tienda para que dos envíos simultáneos no pasen el límite);
  - la bandeja (`admin_plataforma`) filtra por estado, cuenta por estado y lista los abiertos del más antiguo al más nuevo (hasta 100);
  - responder o cambiar el estado queda auditado (`ticket.create`, `ticket.update`).
- **NPS:** `isNpsDue` (7 días de tienda, cada 90) y `npsBreakdown` (promotores 9–10, pasivos 7–8, detractores 0–6, NPS redondeado). `GET /nps/me`, `POST /nps` (409 si no corresponde) y `GET /admin/nps`, con los últimos 90 días y 10 comentarios.
- **Mis datos:**
  - `GET /account/export` envía el JSON adjunto `mis-datos-digitalizatupyme-AAAA-MM-DD.json`, con `no-store`, sin el hash y auditado;
  - `DELETE /account/me` anonimiza en una transacción, como describe el alcance 4, y borra la cookie. Contraseña incorrecta: 401; cuenta demo: 409.
- **Seed demo:** la cuenta `soporte@digitalizatupyme.example` (`SUPPORT_PASSWORD`, o la contraseña documentada en `docs/DEMO.md`) y dos tickets de María, uno abierto y uno resuelto.
- **E2E:** el escenario `nps` (tienda de hace 10 días). Las demás tiendas de prueba quedan "creadas hoy" y se borran los tickets de las cuentas `e2e-*` en cada corrida, para que las pruebas no dependan de la edad de la BD.

**Frontend**
- **`/cuenta`:**
  - "Tus datos": el nombre es editable y el correo se muestra como texto;
  - "Tu tienda": nombre, rubro, WhatsApp y formas de pago, con las reglas del onboarding y el enlace de la vitrina;
  - "Soporte": "Pedir ayuda" y "Tus solicitudes", con estado y respuesta, mostradas como texto;
  - "Privacidad y datos": descargar, y eliminar con un diálogo que pide la contraseña y ELIMINAR. Al eliminar, la sesión se limpia y la landing muestra "Tu cuenta fue eliminada".
  - Ya no está el texto "Pronto podrás editar…".
- **Inicio:** la tarjeta de la encuesta (0 a 10 y un comentario). "Ahora no" la oculta 30 días con una fecha en `localStorage`, y al enviarla muestra "¡Gracias!".
- **`/admin/soporte`:**
  - el layout `admin`, con la marca y "Cerrar sesión";
  - el resumen del NPS;
  - el filtro `?estado=` con contadores;
  - el diálogo para responder y cambiar el estado.
  
  `HOME_BY_ROLE.admin_plataforma` lleva a esta pantalla, y un `admin_tienda` que entra ahí vuelve a su Inicio.
- **Hallazgo corregido:** con la contraseña incorrecta, el 401 de `DELETE /account/me` se trataba como sesión vencida (refresh + reintento + cierre de sesión). Ahora esa llamada no reintenta (`retryOn401: false`).

**Verificación**
- **Backend:** lint, typecheck, build y `npm audit --omit=dev` limpios. **405 pruebas**, entre ellas:
  - `support-rules.test.ts` (4);
  - `account-support.test.ts` (8): edición, tickets y su límite, la bandeja con filtro, contadores, responder, resolver y 403, NPS con `due`/409/resumen y la reaparición a los 90 días, la exportación, la eliminación (anonimiza, cierra sesiones, la vitrina da 404 y el correo queda libre) y la cuenta demo;
  - los checks nuevos en `schema.test.ts` y las rutas en OpenAPI.
- **Frontend:** lint (solo los 5 avisos que ya existían), typecheck, build y audit limpios. **436 pruebas unitarias**, entre ellas las reglas del soporte, el "Ahora no", la tarjeta de soporte, la encuesta, el diálogo de responder, la edición de la tienda y el diálogo de eliminar.
- **E2E:** **137 en verde** con la consola limpia. `account-support.spec.ts` cubre editar, el ticket respondido desde la bandeja y visto por el emprendedor, la encuesta, descargar y eliminar, y axe a 1920, 1440 y 390 px. Capturas en `docs/capturas/4D-1/`.
- **En vivo** con Playwright en los servidores de desarrollo, con la consola sin errores ni warnings:
  - Pepe guardó su tienda, descargó sus datos y creó un ticket;
  - la cuenta de soporte llegó a la bandeja, no pudo resolver sin respuesta y lo resolvió con una;
  - María vio la encuesta en el Inicio y la respondió.
  - Se corrigieron tres detalles vistos en vivo y en las capturas: el radio del NPS quedaba fuera de su etiqueta, el correo largo se cortaba a 390 px y decía "1 respuestas".
