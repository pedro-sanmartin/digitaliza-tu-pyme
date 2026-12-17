# Sprint 00 · Iteración 0D-1 — Layouts de la app
**Estado:** ✅ Spec aprobada (2026-12-17, Pedro San Martín) · 🟢 PR #11 mergeado el 2026-12-17 · **Issue:** #10 · **Rama:** `pedro/0d-1-layouts`, creada desde `main` después del merge de 0C-2 (PR #9)
**Referencias:** STACK §5, §6.3 · `.cursorrules` §2, §4, §5 · `docs/design-system/digitalizatupyme_design_system.md` (Layout & Spacing) · mockups P2–P7 (`onboarding_paso_1`, `dashboard_principal`, `cat_logo_de_productos`, `gesti_n_de_inventario`, `gesti_n_de_pedidos`, `reportes_de_ventas`) · spec 0A-1 (`BottomNav`) · spec 0C-2 (sesión, guardias) · perfil WEB
---

## Objetivo
Dar a la app su estructura de navegación: que el emprendedor pueda **moverse entre Inicio, Productos, Inventario, Pedidos, Reportes y Mi cuenta** desde el celular y el computador, siempre sepa en qué pantalla está, y que las rutas públicas y las inexistentes tengan su propio marco. Cada pantalla futura (2A-1 en adelante) solo llenará su contenido dentro de estos layouts.

## Historias de usuario (por rol)
- **Como emprendedor/a (`admin_tienda`)**, quiero una barra de navegación siempre a mano en el celular, para cambiar entre mis pantallas con el pulgar.
- **Como emprendedor/a en el computador**, quiero ver todas las secciones a la vista, sin buscar menús.
- **Como emprendedor/a**, quiero saber siempre en qué pantalla estoy y poder volver al inicio.
- **Como emprendedor/a**, quiero cerrar sesión desde un lugar fijo (Mi cuenta), no desde el dashboard.
- **Como cualquier persona**, si abro un enlace que no existe, quiero un mensaje claro y un botón para volver.

## Lo que muestran los mockups (P3–P7)
- **Header fijo arriba** (`sticky`, `bg-surface`, borde inferior, contenido en `max-w-6xl`):
  - en **Inicio**: ícono de tienda + nombre de la tienda ("Panadería Doña Rosa") y botón de notificaciones con contador;
  - en **las demás pantallas**: flecha "Volver" + el **título de la pantalla como `h1`** ("Mis productos", "Inventario", "Pedidos", "Reportes") + acciones propias de esa pantalla (buscar, filtros, rango de fechas…).
- **Barra inferior** con 4 ítems: **Inicio, Productos, Pedidos, Mi cuenta**. Inventario marca "Productos" como activo; Reportes no marca ninguno (se llega desde Inicio).
- **Onboarding (P2)** no tiene barra: header propio con "Volver" y "Paso 1 de 4".
- **No definen** la navegación de escritorio: la barra aparece en todos los anchos. En 0A-1, `BottomNav` quedó solo para `< md` (768 px), y STACK §6.3 deja el escritorio para esta iteración.

## Alcance
**Frontend** (sin cambios en el backend)
1. **Estructura** (STACK §5): layouts en `src/shared/layouts/` (`StoreLayout.vue`, `FocusLayout.vue`, `PublicLayout.vue`) y su navegación en `src/app/navigation.ts` (lista única de secciones con etiqueta, ícono `@lucide/vue`, ruta y qué rutas la marcan como activa). Las rutas pasan a ser **anidadas por layout** en `src/app/router/index.ts`.
2. **Shell de tienda (`StoreLayout`)** para `/dashboard`, `/productos`, `/inventario`, `/pedidos`, `/reportes` y `/cuenta`:
   - enlace **"Saltar al contenido"** (primer elemento enfocable, visible al recibir foco) hacia `<main id="contenido">`;
   - **header fijo** según los mockups: en Inicio, la marca de la tienda (decisión 4) y en las demás pantallas el título (`meta.title`) como `h1`, con "Volver al inicio" solo en móvil y un **slot de acciones** para que cada pantalla agregue las suyas;
   - **barra inferior** (`BottomNav`, `< md`) fija abajo, con los ítems de la decisión 2;
   - **navegación de escritorio** (`≥ md`) según la decisión 1;
   - la sección activa se marca con `aria-current="page"` también en rutas hijas (p. ej. `/inventario` marca Productos en la barra).
   - en escritorio el shell ocupa el alto de la ventana y el contenido hace scroll dentro de `main`, no la página (`.cursorrules` §4).
3. **Mi cuenta** según la decisión 3, con **"Cerrar sesión"** (sale del placeholder del dashboard; usa `useLogout` de 0C-2).
4. **Layout de enfoque (`FocusLayout`)** para `/onboarding` según la decisión 5.
5. **Shell público (`PublicLayout`)** para `/` y la 404: header con `AppLogo` (enlace a `/`) y "Iniciar sesión"; si hay sesión, el botón dice "Ir a mi tienda" y lleva a `/dashboard`. `/login` sigue con su tarjeta centrada (0C-2), sin header.
6. **Página 404** (`.cursorrules` §4: "404 propia"): ruta comodín `/:pathMatch(.*)*`, pública, con `EmptyState` ("No encontramos esta página"), `h1` y un botón **"Volver al inicio"** (a `/dashboard` con sesión, a `/` sin ella). No llama a la API para decidir: usa la sesión ya cargada o la recupera como las rutas `guestOnly`.
7. **Título del documento** por ruta (`meta.title`): "Pedidos · DigitalizaTuPyme" (WCAG 2.4.2).
8. **Foco al navegar:** al cambiar de ruta dentro de la app el foco va al `h1` de la nueva pantalla (o a `main`), para que los lectores de pantalla anuncien el cambio; en la primera carga no se mueve.
9. **Placeholders:** las vistas actuales dejan su `h1` propio cuando el header lo muestre (para no duplicarlo) y conservan el texto "Placeholder - Contenido pendiente". El dashboard pasa a mostrar el saludo "Hola, {nombre}" como su `h1`.

## Accesibilidad y UX (`.cursorrules` §2, §4)
- WCAG 2.1 AA con axe en cada layout (shell de tienda en Inicio y en una subpantalla, Mi cuenta, onboarding, landing y 404) a 1920, 1440 y 390 px.
- Landmarks únicos y con nombre: `header`, `nav` ("Navegación principal"; si hay dos `nav` visibles a la vez, nombres distintos), `main`; un solo `h1` por pantalla.
- Teclado: orden lógico (saltar al contenido → header → navegación → contenido), foco visible, nada atrapa el foco.
- Objetivos táctiles ≥ 44 px; la barra inferior no tapa contenido (`main` reserva su alto) y respeta el área segura del celular (`env(safe-area-inset-bottom)`).
- Sin scroll horizontal en 390 / 1440 / 1920 px; solo tokens (`check-tokens`).

## Seguridad y privacidad
- Sin cambios en la autenticación: las rutas anidadas conservan `meta.requiresAuth` y `meta.roles` de 0C-2 (se prueba que siguen protegidas).
- La 404 no revela si una ruta privada existe: una ruta inexistente muestra la 404 con o sin sesión; una ruta privada sin sesión sigue llevando al login.
- Mi cuenta muestra solo el nombre y el correo del propio usuario (`GET /auth/me`).

## Riesgos
- **Rutas anidadas y guardias:** al mover las rutas bajo un layout, `meta` debe seguir aplicándose. Vue Router combina el `meta` de padres e hijos en `to.meta`; se cubre con las pruebas de regresión de 0C-2.
- **Dos navegaciones a la vez:** entre 768 px y el ancho de la decisión 1 no puede quedar la página sin navegación ni con ambas visibles. Se prueba en 768, 1024 y 390 px.

## Criterios de aceptación
1. En 390 px, las pantallas privadas muestran el header y la barra inferior fija con los ítems de la decisión 2; tocar un ítem navega y lo marca con `aria-current="page"` (Inventario marca Productos).
2. Desde `md`, se ve la navegación de escritorio de la decisión 1 y no la barra inferior; todas las secciones son alcanzables con un clic.
3. El header muestra en Inicio la marca de la decisión 4 y en las demás pantallas su título como único `h1`; "Volver al inicio" lleva a `/dashboard`.
4. "Saltar al contenido" es lo primero al presionar Tab y lleva el foco a `main`.
5. Mi cuenta muestra nombre y correo y "Cerrar sesión" funciona como en 0C-2 (vuelve a `/login` y una recarga no recupera la sesión).
6. `/onboarding` usa el layout de enfoque de la decisión 5.
7. Una ruta inexistente muestra la 404 con "Volver al inicio" (a `/` sin sesión y a `/dashboard` con sesión); las rutas privadas sin sesión siguen llevando al login.
8. El título de la pestaña cambia con la pantalla y, al navegar, el foco va al `h1` nuevo.
9. axe sin violaciones, sin scroll horizontal y capturas en `docs/capturas/0D-1/` (shell de tienda, Mi cuenta, 404, onboarding y landing, a 1920 / 1440 / 390 px).
10. **Calidad:** `lint` (incluido `check-tokens`), `typecheck`, `test`, `build` y `npm audit` limpios; E2E en verde; consola sin errores ni warnings inesperados; CI en verde.

## Plan de pruebas
- **Unitarias (Vitest):** `navigation.ts` (sección activa por ruta, incluido Inventario → Productos), `StoreLayout` (título y `h1` por ruta, acciones por slot, enlace de salto), navegación de escritorio (`aria-current`), 404 (destino del botón con y sin sesión), título del documento.
- **E2E (Playwright + axe):** navegar por todas las secciones con la barra (390 px) y con la navegación de escritorio (1440 px), Mi cuenta → cerrar sesión, 404 con y sin sesión, onboarding, teclado (saltar al contenido, orden de foco), regresión de rutas privadas, capturas.
- **En vivo:** recorrer la app en el navegador a 390, 768, 1024 y 1440 px contra la API local.

## Fuera de alcance
- Contenido real de cada pantalla (2A-1, 2B-1, 2C-1, 3A-1, 3C-1) y sus acciones del header (buscar, filtros, rango de fechas).
- Notificaciones y contadores reales (llegan con las alertas de stock y los pedidos).
- Pantalla completa de Mi cuenta (datos de la tienda, plan, cambio de contraseña: 4D-1) y el contenido del onboarding (1B-1).
- Layouts de `admin_plataforma` (Sprint 4) y de la tienda pública del cliente final.

## Decisiones para aprobar
1. **Navegación en escritorio** (los mockups no la definen; `BottomNav` ya se oculta desde `md`):
   - **a)** **Barra lateral fija a la izquierda desde `md` (768 px)**: `AppLogo` arriba, luego Inicio, Productos, Inventario, Pedidos y Reportes con ícono y texto, y Mi cuenta al final. El contenido queda a la derecha en `max-w-6xl`. *(Recomendada: muestra todas las secciones sin menús, crece bien cuando lleguen más, y es el patrón que más se espera en un panel de administración.)*
   - **b)** Enlaces horizontales en el header desde `md`. Más parecido a los mockups, pero 6 secciones más el nombre de la tienda y las acciones de cada pantalla no caben bien en 768–1024 px.
   - **c)** La misma barra inferior en todos los anchos, como en los mockups. Fiel al mockup, pero ocupa una fila entera en escritorio y obliga a revertir la decisión de 0A-1.
2. **Ítems de la barra inferior en móvil:**
   - **a)** **Los 4 del mockup: Inicio, Productos, Pedidos y Mi cuenta.** Inventario se abre desde Productos y Reportes desde Inicio (marcan Productos e Inicio como activos). Mientras esas pantallas no tengan contenido real, Productos e Inicio muestran un enlace provisional a Inventario y a Reportes. *(Recomendada: fiel al mockup y 4 ítems caben holgados en 390 px.)*
   - **b)** 5 ítems: Inicio, Productos, Pedidos, Reportes y Mi cuenta (Inventario dentro de Productos). Reportes queda a un toque, pero se aparta del mockup.
3. **"Mi cuenta" antes de 4D-1:**
   - **a)** **Ruta `/cuenta` con una pantalla simple**: nombre, correo y el botón "Cerrar sesión". 4D-1 la completará después. *(Recomendada: el ítem lleva a una pantalla de verdad, la sección activa se marca igual que las demás y no hace falta un menú desplegable.)*
   - **b)** El ítem abre un menú (hoja inferior en móvil, desplegable en escritorio) con el nombre y "Cerrar sesión". Requiere un componente de menú accesible nuevo.
4. **Qué muestra el header en Inicio** (el nombre de la tienda llega con el onboarding en 1B-1; hoy `/auth/me` no lo entrega):
   - **a)** **Ícono de tienda + "Mi tienda"** como texto provisional; 1B-1 lo reemplaza por el nombre real. **Sin botón de notificaciones** hasta que existan notificaciones reales (un botón que no hace nada o un contador inventado confunde). *(Recomendada.)*
   - **b)** Ícono de tienda + el nombre del usuario ("Pedro"), y el botón de notificaciones visible pero sin contador.
5. **Onboarding:**
   - **a)** **Layout de enfoque**: header mínimo con `AppLogo` y sin navegación, como en el mockup P2 (el "Paso 1 de 4" y su "Volver" los pondrá 1B-1 dentro de la pantalla). *(Recomendada: quien recién se registra no se distrae y termina de configurar su tienda.)*
   - **b)** El mismo shell de tienda que las demás pantallas.

> **Detención:** decisiones aprobadas.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-17 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a · 5.a**.
1. En escritorio (desde `md`, 768 px), barra lateral fija con Inicio, Productos, Inventario, Pedidos, Reportes y Mi cuenta al final.
2. Barra inferior en móvil con los 4 ítems del mockup; Inventario marca Productos y Reportes marca Inicio, con enlaces provisionales en los placeholders.
3. Mi cuenta es la ruta `/cuenta` con nombre, correo y "Cerrar sesión".
4. Header de Inicio con ícono de tienda + "Mi tienda" (provisional hasta 1B-1) y sin botón de notificaciones.
5. `/onboarding` usa un layout de enfoque con `AppLogo` y sin navegación.

## Resultado
Implementada el 2026-12-17 en `pedro/0d-1-layouts` (issue #10); revisión manual de Pedro OK; PR #11, aprobado y mergeado el 2026-12-17. Los 10 criterios se cumplen:

| # | Cómo se verifica |
|---|---|
| 1 | E2E 390 px: barra inferior con Inicio, Productos, Pedidos y Mi cuenta; Inventario marca Productos y Reportes marca Inicio; la barra fija no tapa el contenido. Unitarias de `BottomNav` (`activeOn`) y del shell. |
| 2 | E2E 1440 px: barra lateral con las 6 secciones, un clic a cada una; a 768 px hay barra lateral y nunca dos navegaciones visibles. |
| 3 | E2E y unitarias: en Inicio el header muestra "Mi tienda" sin `h1` ni notificaciones; en las demás, el título como único `h1` y "Volver al inicio" solo en móvil. |
| 4 | E2E de teclado: el primer Tab enfoca "Saltar al contenido" (visible), Enter enfoca `main` y el siguiente Tab sigue en el contenido. |
| 5 | E2E: Mi cuenta muestra nombre y correo (`GET /auth/me`); "Cerrar sesión" vuelve a `/login` y `/cuenta` ya no se recupera. |
| 6 | E2E: `/onboarding` sin navegación, con el logotipo y "Configura tu tienda". |
| 7 | E2E: la 404 sin sesión vuelve a `/` y con sesión a `/dashboard` ("Ir a mi tienda" en el header); la regresión de 0C-2 confirma que las rutas privadas sin sesión siguen yendo al login. |
| 8 | E2E: título de pestaña por pantalla ("Pedidos · DigitalizaTuPyme") y foco en el `h1` nuevo al navegar; unitarias de `effects.ts`. |
| 9 | axe sin violaciones y sin scroll horizontal en landing, 404, Inicio, Pedidos, Mi cuenta y onboarding a 1920 / 1440 / 390 px; capturas en `docs/capturas/0D-1/`. |
| 10 | Frontend: lint + check-tokens, typecheck, 124 pruebas unitarias y build limpios; E2E 40/40 en tres corridas. En vivo (5173 → API en 3000): login, barra lateral, barra inferior a 390 px, Mi cuenta; consola sin errores ni warnings tras una carga limpia. |

**Ajustes durante la implementación**
- **Rutas:** en vez de anidarlas por layout, cada ruta declara `meta.layout` y `App.vue` elige el layout. Evita que dos rutas padre en `/` compitan al resolver la URL y mantiene `meta.requiresAuth` / `meta.roles` donde estaban (0C-2).
- **Header público en móvil:** como en el mockup de la landing, "Iniciar sesión" del header se oculta bajo `sm` (no cabe junto al logo en 390 px) y es un enlace discreto. Para no perder el acceso en móvil, el placeholder de la landing muestra "¿Ya tienes cuenta? Inicia sesión", el enlace que el mockup pone bajo el registro.
- **404 y sesión:** la 404 recupera la sesión (`meta.loadSession`) para decidir adónde vuelve; la landing no, para no pedir `/auth/refresh` a cada visitante. Con sesión, la landing ofrece "Ir a mi tienda" solo si la sesión ya estaba cargada; si no, "Iniciar sesión" lleva al dashboard igual (el login redirige con sesión).
- **`BottomNavItem` → `NavItem`**, con `activeOn` para que una ruta hija marque a su sección; lo usan `BottomNav` y el nuevo `SideNav`. `EmptyState` acepta `titleTag` (la 404 usa `h1`).
- **Cerrar sesión** salió del dashboard y está en Mi cuenta; las E2E de 0C-2 se ajustaron (el 401 de `/auth/me` ahora se prueba en Mi cuenta).
- **Usuarios de E2E:** uno por prueba de layouts, porque cada login abre una sesión, el máximo es 5 por usuario y las pruebas corren en paralelo.
