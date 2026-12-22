# Decisiones de negocio y producto — DigitalizaTuPyme

Registro de decisiones `D-xx` (sección 16 del estándar). Cada una tiene opciones a/b, la **recomendada** y su porqué.
**Estado:** las 25 decisiones de la Fase 0 fueron **adoptadas el 2026-12-16 por Pedro San Martín**. Las nuevas se agregan desde D-26, primero en estado Propuesta.

**Fuentes leídas en la Fase 0 (2026-12-16):** `docs/entregable/PEP801 Entregable Parte II - Avance 4.pdf`, los 7 mockups de `docs/mockups/`, `docs/design-system/digitalizatupyme_design_system.md` y los 3 diagramas de `docs/diagramas/` (Gantt, arquitectura y ER).

## Resumen

| ID | Tema | Adoptada | Estado |
|---|---|---|---|
| D-01 | Flujo Git para el equipo de 3 | a) rama por iteración + PR + merge solo de Pedro | Adoptada 2026-12-16 |
| D-02 | Gestión de tarjetas | a) GitHub Issues + Projects | Adoptada 2026-12-16 |
| D-03 | Alcance del MVP académico | a) pasarelas en sandbox, sin dinero real | Adoptada 2026-12-16 |
| D-04 | Datos demo | a) "Panadería Doña Rosa", coherentes entre pantallas | Adoptada 2026-12-16 |
| D-05 | Imágenes de producto | a) Cloudinary (plan gratuito) | Adoptada 2026-12-16 |
| D-06 | Slug de tienda | a) generado desde el nombre, editable, único | Adoptada 2026-12-16 |
| D-07 | Límite de productos del plan gratuito | a) 100 productos | Adoptada 2026-12-16 |
| D-08 | Qué incluye cada plan | a) reportes básicos gratis, avanzados pagados | Adoptada 2026-12-16 |
| D-09 | Cliente final y vitrina pública | a) vitrina pública sin cuenta | Adoptada 2026-12-16 |
| D-10 | Atención de tickets de soporte | a) bandeja mínima para rol interno | Adoptada 2026-12-16 |
| D-11 | Qué se cobra por pasarela | a) solo la suscripción | Adoptada 2026-12-16 |
| D-12 | Librería de iconos | a) `@lucide/vue` | Adoptada 2026-12-16 |
| D-13 | Gráficos | a) componentes propios SVG/CSS | Adoptada 2026-12-16 |
| D-14 | Exportar PDF / Excel | a) CSV + impresión a PDF del navegador | Adoptada 2026-12-16 |
| D-15 | Datos remotos en el frontend | a) TanStack Query (`@tanstack/vue-query`) | Adoptada 2026-12-16 |
| D-16 | Versión de Node.js | Node 24 LTS (contenido de a) | Adoptada 2026-12-16 |
| D-17 | Notificaciones | a) solo dentro de la app en el MVP | Adoptada 2026-12-16 |
| D-18 | Pantalla "Mi cuenta" | a) ruta `/cuenta` mínima | Adoptada 2026-12-16 |
| D-19 | Ambientes | a) local + producción, con previews de Vercel | Adoptada 2026-12-16 |
| D-20 | Idioma del modelo de datos | a) modelos en inglés mapeados a tablas en español | Adoptada 2026-12-16 |
| D-21 | Momento en que se descuenta el stock | c) al pasar a Despachado | Adoptada 2026-12-16 |
| D-22 | Pasos del onboarding y definición de "activación" | a) 4 pasos; activación = 4 pasos + 1 producto publicado | Adoptada 2026-12-16 |
| D-23 | Registro: consentimiento y verificación de correo | a) casilla obligatoria, sin verificación en el MVP | Adoptada 2026-12-16 |
| D-24 | Cookie de refresh entre Vercel y Railway | a) proxy de Vercel, mismo origen | Adoptada 2026-12-16 |
| D-25 | Uso de la carpeta `database/` | a) documentación del modelo y scripts de respaldo | Adoptada 2026-12-16 |
| D-26 | Tono de advertencia (ámbar) en el sistema de diseño | a) tokens `warning`, `warning-container`, `on-warning-container` y `error-container` | Adoptada 2026-12-17 |
| D-27 | Textos legales para publicar la demo | a) textos de demostración con aviso visible, redactados por la IA | Adoptada 2026-12-21 |

---

## D-01 · Flujo Git para un equipo de 3
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. Ramas con el nombre que defina Pedro al crearlas: `<usuario>/<id>-<slug>` (p. ej. `pedro/0a-1-sistema-diseno-frontend`); la issue se enlaza desde el PR con `Closes #N`.
**Contexto:** el entregable (§5.1.1) propone tres ramas permanentes (`main`, `develop`, `staging`) más ramas por funcionalidad. El estándar (§7, §8) usa una rama por iteración desde `main`, PR obligatorio y merge solo humano.
- **a)** Rama por iteración desde `main` (`<usuario>/<issue>-<id>-<slug>`, p. ej. `pedro/12-0a-1-sistema-diseno`), PR con CI en verde, **merge solo humano con Squash and merge**. Pedro aprueba todos los PR (la implementación completa es de Pedro + IA, aclarado el 2026-12-17). Sin `develop` ni `staging`. *(Recomendada: menos ramas que sincronizar, trazabilidad 1 iteración = 1 rama = 1 PR, y Vercel crea un preview por PR que reemplaza a `staging`.)*
- **b)** Git Flow del entregable (`main` / `staging` / `develop` + feature branches). Más ceremonia y conflictos para 3 personas.

## D-02 · Gestión de tarjetas
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el estándar usa Linear y el entregable menciona Trello + GitHub Projects.
- **a)** **GitHub Issues + GitHub Projects** (tablero Kanban). Labels `Feature` / `Improvement` / `Bug`, milestone = sprint, la issue se cierra desde el PR (`Closes #N`). *(Recomendada: gratis, vive junto al código, sin integraciones extra.)*
- **b)** Linear (plan gratuito) con integración GitHub. Agrega otra herramienta para el equipo.

`docs/LINEAR_ESTRUCTURA.md` mantiene su nombre del estándar, pero queda escrito para GitHub Issues.

## D-03 · Alcance del MVP académico
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** MVP completo con **WebPay en modo integración y Mercado Pago en sandbox**, sin dinero real; la vitrina y la suscripción funcionan de punta a punta con tarjetas de prueba. *(Recomendada: cumple la validación de Lean Startup del entregable sin contratos comerciales ni riesgos financieros.)*
- **b)** Pasarelas en producción con dinero real. Requiere contrato con Transbank, inicio de actividades y facturación.

## D-04 · Datos demo
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** los mockups no son coherentes entre sí. El catálogo muestra 6 productos, pero el dashboard dice "24 de 100". El inventario dice "21 en stock / 3 bajo / 1 agotado", pero su tabla muestra 4 normales, 1 bajo y 1 agotado. Pedidos dice "Todos (22)" y muestra 6 filas.
- **a)** **"Panadería Doña Rosa"** (dueña María), con los 6 productos de los mockups y sus stocks y mínimos (Marraqueta 45/20, Hallulla 38/15, Pan amasado 22/10, Torta de chocolate 3/5, Empanada de pino 18/10, Sopaipillas 0/20), los 6 pedidos #001–#006 con sus estados e historial de ventas semanal entre $32.000 y $50.000 (los montos diarios de Reportes). **Los contadores se calculan desde los datos**, aunque no coincidan con los números fijos de los mockups. *(Recomendada: la app muestra datos reales y coherentes.)*
- **b)** Sembrar 24 productos y 22 pedidos para que los números calcen con los mockups. Más datos sin valor adicional.

## D-05 · Almacenamiento de imágenes de producto
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** **Cloudinary (plan gratuito)**: subida firmada desde el backend (el frontend pide una firma de corta vida y sube directo), con validación de tipo y tamaño, transformación a WebP y tamaños por dispositivo. *(Recomendada: CDN incluido y sin gestión de volúmenes. Las imágenes de catálogo son públicas por naturaleza, así que una URL pública es aceptable; queda justificado frente a la regla de URL firmada del estándar §10.)*
- **b)** Volumen de Railway servido por el backend. Consume ancho de banda de la API, no tiene CDN y requiere respaldar el volumen.

## D-06 · Slug de la tienda
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** Se genera desde el nombre del negocio (minúsculas, sin tildes, guiones; p. ej. `panaderia-dona-rosa`). Es **editable** en "Mi cuenta", único (índice único en BD), validado en el backend (3–60 caracteres, `[a-z0-9-]`, lista de palabras reservadas como `api`, `admin` o `login`) y se agrega un sufijo numérico si ya existe. *(Recomendada.)*
- **b)** Slug fijo, no editable. Más simple, pero el emprendedor no puede corregir un nombre mal escrito.

## D-07 · Límite de productos del plan gratuito ⚠ contradicción
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. Límite confirmado: **100 productos** (coincide con los mockups "24 de 100").
**Contexto:** los mockups del catálogo y del dashboard muestran **"24 de 100 productos"**. El entregable (§6.4.1, plan B) dice "reducir temporalmente el plan gratuito a 5 productos **(desde 10)**", lo que implica un límite de **10**. La tabla `planes.limite_productos` permite cualquiera de los dos.
- **a)** **100 productos** en el plan gratuito (RB-01). El límite queda en la tabla `planes`, así que cambiarlo no requiere código. *(Recomendada: coincide con los mockups y con la instrucción de la Fase 0. Hay que corregir el entregable si se adopta.)*
- **b)** 10 productos, como implica el entregable. Incentiva más la conversión, pero contradice los mockups.

## D-08 · Qué incluye cada plan
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el entregable dice que el upgrade se sugiere "al alcanzar el límite de productos o necesitar **reportes avanzados**" (`planes.reportes_avanzados`), pero no define qué es un reporte avanzado.
- **a)** **Gratis:** pantalla de Reportes con los últimos 7 días (ventas totales, pedidos, ticket promedio, ventas de la semana y más vendidos). **Plan Emprendedor:** rango de fechas libre, ventas por canal, comparación con el período anterior y exportación. *(Recomendada: el valor básico es gratis y el avanzado justifica el pago.)*
- **b)** La pantalla de Reportes completa solo en el plan pagado. Riesgo para la activación.

## D-09 · Cliente final y vitrina pública
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** la arquitectura muestra al "Cliente final" navegando la tienda desde el móvil, pero ninguno de los 7 mockups es una vitrina pública. El ER guarda el pedido con `cliente_nombre`, `cliente_email` y `cliente_telefono`, sin relación con `usuarios`.
- **a)** **Vitrina pública sin cuenta** en `/t/:slug` (catálogo publicado y formulario de pedido con nombre, teléfono y correo). El pedido se crea con `canal_origen = 'web'`. `cliente_final` queda como **actor anónimo**, no como cuenta; el único rol con login en el MVP es `admin_tienda`. *(Recomendada: coincide con el ER, evita guardar contraseñas de terceros y reduce los datos personales tratados bajo la Ley 19.628.)*
- **b)** Cuenta con login para el cliente final (rol `cliente_final`). Requiere tablas y flujos extra que no están en el ER.

## D-10 · Atención de tickets de soporte
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el entregable incluye tickets de soporte integrados en la plataforma (`tickets_soporte`), atendidos por Rodrigo, pero no hay mockup.
- **a)** Rol interno **`admin_plataforma`** con una bandeja mínima (lista de tickets, cambio de estado y respuesta por correo fuera de la app). El emprendedor crea tickets desde "Mi cuenta". *(Recomendada.)*
- **b)** Los tickets solo se guardan y se notifican por correo; se gestionan fuera de la app.

## D-11 · Qué se cobra con las pasarelas
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** la tabla `pagos` tiene `venta_id` y `suscripcion_id`. Cobrar las compras de los clientes finales exige que cada tienda tenga su propio código de comercio (WebPay) o un esquema marketplace (Mercado Pago).
- **a)** Las pasarelas cobran **solo la suscripción** al Plan Emprendedor (WebPay y Mercado Pago en sandbox, con webhook o confirmación y conciliación). Los pedidos de la vitrina se pagan como hoy (transferencia o en persona, coordinado por WhatsApp) y se registran como pedidos. `pagos.venta_id` queda para una fase posterior. *(Recomendada: un solo flujo de pago, verificable en sandbox y sin custodiar dinero de terceros.)*
- **b)** Además, cobrar los pedidos de la vitrina con Mercado Pago (modo marketplace por tienda). Mucho más alcance y riesgo.

## D-12 · Librería de iconos
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. La migración a `@lucide/vue` se hace en la iteración 0A-1.
**Contexto:** los mockups usan Material Symbols. El stack define lucide, pero el paquete instalado `lucide-vue-next@1.0.0` está **deprecado** y su reemplazo oficial es `@lucide/vue` (1.93.0).
- **a)** Migrar a **`@lucide/vue`** (misma API, mantenido) y mapear cada icono de Material a su equivalente en Lucide (`home`→`House`, `inventory_2`→`Package`, `receipt_long`→`ReceiptText`, etc.). *(Recomendada: mismo proveedor del stack y sin dependencia deprecada.)*
- **b)** Mantener `lucide-vue-next` 1.0.0. No recibirá actualizaciones.

## D-13 · Gráficos (dashboard y reportes)
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** **Componentes propios en SVG/CSS** dentro de `shared/` (barras semanales, barras horizontales de más vendidos y dona de canales), con accesibilidad (tabla alternativa o `aria-label`). *(Recomendada: son 3 gráficos simples, no se agrega una dependencia fuera del stack y el bundle se mantiene bajo 200 KB gz, meta del entregable §6.3.1.)*
- **b)** Una librería (Chart.js + vue-chartjs). Requiere aprobar una dependencia nueva.

## D-14 · Exportar PDF / Excel (reportes e inventario)
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** **CSV** generado en el backend (abre en Excel) y **"Guardar como PDF"** con una hoja de estilos de impresión, sin dependencias. *(Recomendada para el MVP.)*
- **b)** Generar PDF y XLSX en el servidor con librerías (p. ej. pdfkit, exceljs). Requiere aprobar dependencias nuevas.

## D-15 · Datos remotos en el frontend
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
- **a)** **TanStack Query para Vue (`@tanstack/vue-query` 5.x)**: caché, reintentos, invalidación y estados de carga y error uniformes. Pinia solo para estado global (sesión y UI). Se instala en la iteración que consuma la API por primera vez (0C-2). *(Recomendada: el estándar la indica para Vue y simplifica los 4 estados.)*
- **b)** Composables propios con `fetch` y Pinia. Más código propio que mantener.

## D-16 · Versión de Node.js
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. Aprobada como "b", pero la aclaración pide **Node 24 LTS en todo (local, CI y Railway)**, que es el contenido de la opción **a**. Se registra Node 24.
**Contexto:** la Fase 0 pide `setup-node 22`. Al 2026-12-16, Node 22 ("Jod") está en mantenimiento (fin de soporte: abril de 2027), Node 24 ("Krypton") es LTS activo y Node 26 ("Lithium") es LTS nuevo. El equipo local usa Node 24.16.
- **a)** **Node 24 LTS** en local, CI y Railway (`engines` y `.nvmrc`). *(Recomendada: LTS activo hasta abril de 2028, igual al equipo local y probado con Vite 8.)*
- **b)** Node 22, como pide la Fase 0. Queda sin soporte durante el proyecto.

Aplicado: CI en Node 24, `.nvmrc` = 24 y `engines.node` en `frontend/package.json`; Railway usará Node 24 (0B-1 / 5B-1).

## D-17 · Notificaciones (stock bajo y pedidos nuevos)
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el onboarding dice "Este número se usará para que te avisemos cuando tengas pedidos nuevos" (WhatsApp), pero el stack no incluye un proveedor de WhatsApp.
- **a)** En el MVP, **solo dentro de la app**: campana con contador y banner de stock bajo (RB-03). Se ajusta el texto del onboarding a "para que tus clientes te contacten". WhatsApp o correo quedan para después. *(Recomendada.)*
- **b)** Correo transaccional desde el MVP (requiere proveedor SMTP en producción).

## D-18 · Pantalla "Mi cuenta"
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** la barra inferior de todos los mockups tiene "Mi cuenta", pero no existe ese mockup ni esa ruta.
- **a)** Agregar la ruta **`/cuenta`** con lo mínimo: datos de la tienda y del slug, plan actual y upgrade, soporte (crear ticket), privacidad (descargar o eliminar mis datos, Ley 19.628) y cerrar sesión. Se construye en el Sprint 4. *(Recomendada.)*
- **b)** Ocultar "Mi cuenta" hasta tener un mockup.

## D-19 · Ambientes
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el entregable menciona desarrollo, staging y producción. El estándar no exige staging en N2.
- **a)** **Local → producción**, con **previews de Vercel por PR** contra la API de producción en modo sandbox; sin staging permanente. *(Recomendada: costo cero adicional.)*
- **b)** Staging completo en Railway (otra BD y otro servicio). Duplica el costo y la operación.

## D-20 · Idioma del modelo de datos
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el ER está en español (`tiendas`, `ventas`, `precio_clp`), el estándar pide código en inglés y la UI dice "pedidos" donde el ER dice `ventas`.
- **a)** **Modelos de Prisma y código en inglés, mapeados a tablas y columnas en español del ER** con `@@map` / `@map` (p. ej. `model Order { … @@map("ventas") }`). En la UI siempre se dice "pedido". *(Recomendada: respeta el ER entregado y el estándar.)*
- **b)** Todo en español (modelos, código y tablas). Contradice el estándar.

## D-21 · Momento en que se descuenta el stock
**✅ Adoptada: c** · 2026-12-16 · aprobó Pedro San Martín. Variante nueva definida por Pedro (ver opción c).
**Contexto:** RB-04 define los estados del pedido, pero no dice cuándo se descuenta el stock ni qué pasa al cancelar.
- **a)** El stock se **descuenta al crear el pedido** (movimiento `salida`) y se **repone al cancelar** (movimiento `entrada`, motivo "cancelación"). No se puede crear un pedido sin stock suficiente. *(Recomendada: evita vender lo que no hay desde la vitrina.)*
- **b)** Se descuenta al aceptar el pedido (`nuevo → en_preparacion`). Permite pedidos que luego no se pueden cumplir.
- **c)** **Adoptada.** El stock se **descuenta cuando el pedido pasa a `despachado`** (movimiento `salida`, motivo "pedido #N"), no antes, para que cancelar un pedido `nuevo` o `en_preparacion` no requiera reponer nada. Consecuencias:
  - Al **crear** un pedido (vitrina o manual) se valida que `stock_actual` alcance para cada ítem (409 si no). Es un control blando: no reserva stock.
  - Al **pasar a `despachado`** se vuelve a validar dentro de una transacción con bloqueo de fila; si ya no hay stock suficiente → 409 con mensaje claro, y el pedido queda en `en_preparacion`.
  - Si dos pedidos compiten por el mismo stock, el emprendedor lo ve al despachar (**riesgo aceptado**: posible sobreventa desde la vitrina, que se resuelve con el cliente).
  - Un pedido `despachado` o `entregado` no se puede cancelar (RB-04), así que nunca hay que reponer stock por cancelación.

## D-22 · Pasos del onboarding y definición de "activación"
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. Pasos confirmados por Pedro, con la definición de activación ajustada (ver abajo).
**Contexto:** solo existe el mockup del paso 1 de 4. El entregable define la activación de dos formas: "completa su perfil, publica sus primeros 5 productos y configura su primer método de pago" (§2.1) y "usuarios que completan onboarding" (§5.1.4).
- **a)** **Paso 1:** datos del negocio (nombre, rubro, WhatsApp). **Paso 2:** apariencia (logo y colores, opcional). **Paso 3:** primeros productos (mínimo 1, sugeridos 5). **Paso 4:** cómo recibes pagos (efectivo, transferencia o a coordinar) y compartir el enlace de la vitrina. Guardado parcial en `tiendas.estado_onboarding`. **Usuario activado** = onboarding completo y 5 productos publicados. *(Recomendada.)*
- **b)** Que el equipo (Rodrigo) defina los pasos antes del Sprint 1.

**Definición aprobada:** (1) datos del negocio, (2) logo y colores, (3) primer producto, (4) método de pago. **Usuario activado** = completó los 4 pasos **y** tiene al menos **1 producto publicado**. Esto reemplaza el "5 productos publicados" de la opción a; el entregable §2.1 sugería 5 y se recomienda alinearlo.

## D-23 · Registro: consentimiento y verificación de correo
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el formulario de registro de la landing pide solo correo y contraseña, sin aceptación de privacidad. RB-08 la exige y `usuarios.consentimiento_privacidad` existe. Los textos de Términos y Privacidad deben redactarlos humanos; la IA no inventa textos legales.
- **a)** Casilla **obligatoria y sin marcar por defecto** ("Acepto los Términos y la Política de privacidad"), con enlaces, y se guarda la fecha de aceptación. **Sin verificación de correo en el MVP**, compensado con rate limiting. Rodrigo redacta los textos legales. *(Recomendada.)*
- **b)** Casilla + verificación de correo obligatoria. Requiere SMTP real desde el Sprint 1.

## D-24 · Cookie de refresh entre Vercel y Railway
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín. El rewrite se configura en 5B-1, cuando exista la URL de la API en Railway.
**Contexto:** el refresh token va en una cookie `HttpOnly; Secure; SameSite`. Con el frontend en `*.vercel.app` y la API en `*.up.railway.app`, la cookie sería de terceros (`SameSite=None`), y los navegadores las bloquean cada vez más.
- **a)** **Rewrite de Vercel** (`/api/*` → API en Railway): el navegador ve un solo origen, así que la cookie queda `SameSite=Strict`, sin CORS en producción. Cuando exista el dominio propio, se puede pasar a `api.digitalizatupyme.cl`. *(Recomendada.)*
- **b)** Usar ya un dominio propio con un subdominio para la API (mismo sitio). Requiere comprar el dominio antes del Sprint 5.

## D-25 · Uso de la carpeta `database/`
**✅ Adoptada: a** · 2026-12-16 · aprobó Pedro San Martín.
**Contexto:** el README asigna a `database/` los esquemas, migraciones y seeds. Con Prisma, las migraciones viven en `backend/prisma/migrations`.
- **a)** El esquema, las migraciones y el seed van en **`backend/prisma/`**. `database/` guarda el ER fuente (`schema.dbml` de dbdiagram.io), el diccionario de datos y los scripts de respaldo y restauración (`pg_dump`). *(Recomendada: una sola fuente del esquema.)*
- **b)** Mover Prisma a `database/`. Rompe la convención de Prisma y complica la CI.

## D-26 · Tono de advertencia (ámbar) en el sistema de diseño
**✅ Adoptada: a** · 2026-12-17 · aprobó Pedro San Martín (surge en 0A-1, el 2026-12-16). Los tokens se agregan en la primera iteración cuya pantalla los use.
**Contexto:** los mockups de inventario, pedidos, catálogo, dashboard y reportes usan colores que **no son tokens** del design system: ámbar `#FEF3C7` / `#92400E` / `#D97706` ("En preparación", "Stock bajo") y rojo claro `#FEE2E2` / `#FCA5A5` (alertas). `.cursorrules` §4 prohíbe colores sueltos, así que 0A-1 los resolvió solo con tokens: "En preparación" = `primary-container` + `on-primary-container`; "Stock bajo" y advertencias = borde `error` sobre `surface`; los fondos de alerta suaves no existen todavía.
- **a)** Agregar al `@theme` un tono de advertencia y uno de error suave con nombre de token (`warning-container` `#FEF3C7`, `on-warning-container` `#92400E`, `warning` `#D97706`, `error-container` `#FEE2E2`), documentarlos en el design system y usarlos en `StatusChip`, `AppBadge` y las alertas. Contraste: `#92400E` sobre `#FEF3C7` ≈ 6,4:1 (AA). *(Recomendada: respeta los mockups y mantiene la regla de solo tokens.)*
- **b)** Mantener lo implementado en 0A-1 (solo los tokens actuales) y que las pantallas sigan sin ámbar.

## D-27 · Textos legales para publicar la demo
**✅ Adoptada: a** · 2026-12-21 · aprobó Pedro San Martín (decisión 1 de 5B-1).
**Contexto:** D-23 dejó la redacción de Términos y Privacidad en manos humanas y el plan bloqueaba el despliegue hasta tenerlos. Pedro decidió publicar la demo sin pedir textos externos ("con que sea una demo funcional basta y sobra").
- **a)** La IA redacta textos de **demostración** basados en la Ley 19.628 y en lo que hace el MVP, con un aviso visible al inicio de cada página: "Texto de demostración: no fue revisado por un abogado y no tiene validez legal". Antes de usar la plataforma con clientes reales, un abogado debe revisarlos o reemplazarlos. *(Recomendada: la demo queda completa sin insumos externos y el aviso evita que se confundan con textos vigentes.)*
- **b)** Mantener "Texto en preparación" y dejar el bloqueo documentado.
