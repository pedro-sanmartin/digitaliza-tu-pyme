# Sprint 00 · Iteración 0A-1 — Sistema de diseño frontend
**Estado:** ✅ Spec aprobada (2026-12-16, Pedro San Martín) · **Issue:** #2 · **Rama:** `pedro/0a-1-sistema-diseno-frontend`, creada desde `main` después del merge de `pedro/fase-0-arranque`
**Referencias:** `docs/design-system/digitalizatupyme_design_system.md` · `docs/mockups/*.html` · STACK §6 · ADR-0003 · `.cursorrules` §2, §4 · D-12, D-13 · perfil WEB
---

## Objetivo
Construir la base visual del frontend en `frontend/src/shared/`: tokens completos en `@theme`, fuentes y un set de componentes base coherentes con el design system, para que las pantallas de los sprints 1–3 se armen sin estilos sueltos. **Sin lógica de negocio ni llamadas a la API.**

## Historias de usuario (por rol)
- **Como desarrollador del equipo**, quiero componentes base con las variantes del design system, para construir las 7 pantallas sin repetir clases ni inventar colores.
- **Como revisor (Pedro)**, quiero una página `/design-system` con todos los componentes y sus estados, para validar visualmente contra los mockups en 3 anchos.
- **Como microemprendedor/a** (indirecto), quiero botones, textos y campos legibles y fáciles de tocar en mi celular, con contraste suficiente.

## Alcance
**Frontend (único alcance)**
1. **Tokens (`src/assets/main.css`, `@theme`)**: agregar los `on-*` que faltan (`on-primary`, `on-primary-container`, `on-secondary`, `on-secondary-container`, `on-accent`, `on-error`), la familia `--font-mono` (Spline Sans Mono), radios (`--radius-sm` 8, `--radius-md` 12, `--radius-lg` 16, `--radius-xl` 24), sombras suaves con tinte azul (`--shadow-sm`, `--shadow-md`), duraciones y curvas de motion, escala tipográfica como utilidades (`text-titulo-principal`, `text-body-md`, etc.) y espaciados con nombre (`page-margin`, `section-sm`, `section-lg`). Se conservan los tokens existentes.
2. **Fuentes**: Instrument Sans (400/600/700), Poppins (400/500/600/700) y Spline Sans Mono (400), según la decisión 3.
3. **Componentes en `src/shared/ui/`** (cada uno con `<script setup lang="ts">`, props tipadas y solo tokens):

| Componente | Variantes / props | Referencia en los mockups |
|---|---|---|
| `AppButton` | `variant`: primary (verde de conversión), secondary (borde primary), ghost, danger · `size`: md, lg · `icon`, `iconPosition`, `loading`, `disabled`, `block`, `as` (button o router-link) | "Crear mi tienda gratis", "Ver cómo funciona", "Aceptar", "Reponer" |
| `AppCard` | `variant`: elevated, outlined, interactive · `padding` · slots header/default/footer | Tarjetas de beneficios, KPIs y productos |
| `InputField` | `label`, `type`, `hint`, `error`, `prefix` (p. ej. +56), `icon`, `required` · `v-model` · `aria-describedby` automático | Registro, onboarding, búsqueda |
| `AppBadge` | `tone`: neutral, info, success, warning, danger · `size` | Contador de notificaciones, "+12%" |
| `StatusChip` | `kind`: `stock` (normal, bajo, agotado) o `order` (nuevo, en_preparacion, despachado, entregado, cancelado) · con icono + texto (no solo color) | Inventario, pedidos, catálogo |
| `KpiCard` | `label`, `value`, `icon`, `trend` (up, down y %), `hint`, `to` (enlace opcional) · número en Spline Sans Mono | Dashboard, inventario, pedidos, reportes |
| `BottomNav` | `items` (label, icono, ruta) · ítem activo con `aria-current="page"` · solo en < `md` | Barra inferior de P3–P7 |
| Estados | `SkeletonBlock`, `EmptyState` (icono, título, texto y acción), `ErrorState` (mensaje + "Reintentar") | 4 estados obligatorios |

4. **Utilidad** `src/shared/lib/format.ts`: `formatCLP(n)` → `$1.500` (RB-07), con test.
5. **Página `/design-system`** (`src/features/design-system/pages/DesignSystemPage.vue`): colores con su nombre y hex, tipografía, radios, sombras y cada componente con todas sus variantes y estados. **Ruta registrada solo si `import.meta.env.DEV`**, así no se publica en producción.
6. **Calidad**: ESLint (`eslint` + `eslint-plugin-vue` + `typescript-eslint`, config plana) con script `lint`; Vitest + `@vue/test-utils` + `jsdom` con script `test`; Playwright + `@axe-core/playwright` para la revisión visual y de accesibilidad de `/design-system`.

**Backend · datos demo:** no aplica.

## Modelo de datos
No aplica (sin migraciones).

## API
No aplica.

## Seguridad y privacidad
- Sin datos personales ni llamadas de red. `/design-system` no existe en el build de producción (verificado buscando la ruta en `dist/`).
- Con fuentes self-hosted (decisión 3a) no hay llamadas a terceros, lo que prepara una CSP estricta (`font-src 'self'`).
- Ningún componente usa `v-html`.

## Riesgos
- **Accesibilidad propia** (ADR-0003): foco visible, contraste y roles quedan a nuestro cargo → axe + teclado en `/design-system`.
- **Contraste del verde**: `secondary` `#10B981` con texto blanco **no** alcanza AA. Se usa `on-secondary` `#002113`, como define el design system.
- **Contraste de chips de estado** sobre fondos suaves: se usan tonos oscuros (`on-*-container`) para el texto.
- **Deriva del diseño**: un componente que no calza con los mockups se corrige comparando capturas lado a lado.

## Criterios de aceptación
1. `@theme` contiene **todos** los tokens del design system (colores con sus `on-*`, 3 familias tipográficas, escala tipográfica, radios, espaciado con nombre y motion) con los valores exactos del documento.
2. Los 8 componentes base + 3 de estado existen en `src/shared/ui/` con props tipadas y se exportan desde `src/shared/ui/index.ts`.
3. **0 colores sueltos**: una búsqueda de `#[0-9a-fA-F]{3,6}`, `rgb(` y clases de paleta de Tailwind (`blue-`, `green-`, `gray-`, etc.) en `src/shared` y `src/features` no da resultados (fuera de `main.css`).
4. `/design-system` muestra cada componente con todas sus variantes y los estados hover, foco, deshabilitado, cargando y error, y solo existe en desarrollo.
5. `StatusChip` comunica el estado con icono + texto (no solo color) y cumple contraste AA en todas sus variantes.
6. `BottomNav` marca el ítem activo con `aria-current="page"`, funciona con teclado y no aparece desde `md`.
7. `formatCLP(1500)` → `$1.500`; `formatCLP(0)` → `$0` (tests).
8. Las 3 fuentes cargan (verificado en la pestaña de red o en la captura) y el texto de respaldo no salta de forma visible (`font-display: swap`).
9. `prefers-reduced-motion: reduce` desactiva las transiciones de los componentes.
10. **Calidad:** `npm run lint`, `npm run typecheck`, `npm run test` y `npm run build` limpios; CI en verde; axe sin violaciones serias ni críticas en `/design-system`; capturas a 1920, 1440 y 390 px revisadas, sin scroll horizontal; consola sin errores; las vistas placeholder siguen funcionando igual.

## Plan de pruebas
- **Unitarias (Vitest):** render de cada variante, emisión de eventos (`click`, `update:modelValue`), `disabled`/`loading` bloquean el click, `InputField` asocia `label` y `error` por id, `BottomNav` marca el activo, `formatCLP`.
- **E2E / visual (Playwright):** abrir `/design-system` a 1920×950, 1440×780 y 390×844; capturas en `docs/capturas/0A-1/`; axe sobre la página; recorrido con Tab por los controles.
- **Negativos:** `AppButton` con `loading` no emite `click`; `InputField` con `error` expone `aria-invalid="true"`.
- **Regresión:** las 7 rutas placeholder siguen respondiendo y el build no crece más de lo esperado (se reporta el tamaño gz del bundle inicial).

## Fuera de alcance
- Implementar las pantallas reales (landing, onboarding, dashboard, etc.) y tocar las 7 vistas placeholder.
- Layouts y shells con navegación (0D-1), cliente HTTP, sesión y TanStack Query (0C-2).
- Componentes de gráficos (se construyen en 2C-1 / 3C-1 si se aprueba D-13a).
- Modal persistente, tabs y select avanzados (se agregan en la primera iteración que los necesite).
- Storybook (ver decisión 2).

## Decisiones para aprobar
1. **Librería de iconos:**
   - **a)** Migrar a **`@lucide/vue`** (reemplazo oficial y mantenido; misma API) y desinstalar `lucide-vue-next`. *(Recomendada: `lucide-vue-next@1.0.0` está deprecado y no recibirá iconos ni correcciones. Coincide con D-12.)*
   - **b)** Mantener `lucide-vue-next`, ya instalado.
   - **c)** Heroicons (`@heroicons/vue`). Cambia el proveedor del stack definido y tiene menos iconos para el dominio (inventario, recibos).
2. **Catálogo visual de componentes:**
   - **a)** **Página `/design-system`** dentro de la app, solo en desarrollo. *(Recomendada: cero dependencias nuevas, usa el mismo Tailwind y router, y Playwright la captura directo.)*
   - **b)** Storybook 9. Agrega unas 80 dependencias de desarrollo y una configuración aparte que mantener para un set de unos 10 componentes.
3. **Carga de fuentes:**
   - **a)** **Self-hosted**: archivos `woff2` (licencia OFL) en `frontend/public/fonts/` con `@font-face` y `font-display: swap`, solo con los pesos usados. *(Recomendada: sin terceros, compatible con una CSP estricta, sin enviar IP del usuario a Google y mejor tiempo de carga.)*
   - **b)** Google Fonts por CDN, como en los mockups. Más simple, pero agrega dos orígenes a la CSP e implica una transferencia de datos a terceros.
   - **c)** Paquetes `@fontsource/*` (3 dependencias nuevas). Equivalente a (a), pero vía npm.
4. **Herramientas de calidad que entran en esta iteración** (dependencias de desarrollo nuevas, a registrar en el STACK):
   - **a)** **ESLint + `eslint-plugin-vue` + `typescript-eslint`, Vitest + `@vue/test-utils` + `jsdom`, Playwright + `@axe-core/playwright`**. *(Recomendada: la Definición de Terminado y la CI las requieren desde la primera iteración con UI.)*
   - **b)** Solo ESLint y Vitest ahora; Playwright en 0D-1. La revisión visual a 3 anchos de esta iteración quedaría manual.

> **Detención:** decisiones aprobadas. El código empieza cuando la Fase 0 esté en `main` y exista la rama `pedro/0a-1-sistema-diseno-frontend`.

## Decisiones tomadas al aprobar
Aprobadas el 2026-12-16 por Pedro San Martín: **1.a · 2.a · 3.a · 4.a**.
1. **Iconos:** migrar a `@lucide/vue` y desinstalar `lucide-vue-next` (coincide con D-12).
2. **Catálogo de componentes:** página `/design-system` solo en desarrollo, sin Storybook.
3. **Fuentes:** self-hosted en `frontend/public/fonts/` (woff2, OFL) con `font-display: swap`.
4. **Calidad:** entran ESLint + `eslint-plugin-vue` + `typescript-eslint`, Vitest + `@vue/test-utils` + `jsdom` y Playwright + `@axe-core/playwright` (se registran en STACK §3.3 al cerrar la iteración).

Contexto de la Fase 0 que aplica a esta iteración: Node 24 LTS (D-16), gráficos propios sin librería (D-13, fuera de alcance aquí) y `formatCLP` para RB-07.

## Resultado
**Estado:** implementada y verificada localmente el 2026-12-16; revisada a mano por Pedro el mismo día (OK para PR). CI: se completa en el PR.

**Entregado**
- `src/assets/main.css`: `@theme` completo (20 colores, 5 familias `font-titulo/headline/body/label/mono`, 14 tamaños con interlineado, peso y tracking, 8 espaciados con nombre, radios sm–xl, `shadow-sm/md` con tinte de `primary`, `ease-*` y `duration-*` de motion). Se anulan las paletas, radios, sombras y familias por defecto de Tailwind: `bg-blue-600` o `shadow-lg` no generan CSS. Foco visible global y `prefers-reduced-motion`.
- Fuentes self-hosted en `public/fonts/` (74 KB en total: Instrument Sans variable 400–700, Poppins 400/500/600/700 y Spline Sans Mono 400; woff2 latin, licencias OFL incluidas) con `font-display: swap` y precarga en `index.html` (que ahora tiene `lang="es-CL"` y el título "DigitalizaTuPyme").
- `src/shared/ui/`: `AppButton`, `AppCard`, `InputField`, `AppBadge`, `StatusChip`, `KpiCard`, `BottomNav`, `SkeletonBlock`, `EmptyState`, `ErrorState` + `types.ts` e `index.ts`. `src/shared/lib/format.ts`: `formatCLP` y `formatNumber`.
- `/design-system` en `src/features/design-system/` (ruta solo con `import.meta.env.DEV`). Los hex se leen en tiempo de ejecución desde las variables CSS: `main.css` es la única fuente.
- `lucide-vue-next` reemplazado por `@lucide/vue` 1.93.
- Herramientas: ESLint 10 + `eslint-plugin-vue` + `typescript-eslint` (config plana con las reglas de `.cursorrules` §2–3), `scripts/check-tokens.mjs` dentro de `npm run lint`, Vitest 5 + `@vue/test-utils` + `jsdom`, Playwright 1.66 + `@axe-core/playwright` con guardia de consola (falla ante cualquier error, warning, excepción o HTTP ≥ 400). CI: se agregan `test` y E2E.

**Verificación por criterio**
| # | Resultado | Evidencia |
|---|---|---|
| 1 | ✅ | `main.css`; la página muestra cada token y su valor real |
| 2 | ✅ | 8 + 3 componentes exportados desde `src/shared/ui/index.ts` |
| 3 | ✅ | `check-tokens`: 0 hallazgos en `src/shared`, `src/features`, `src/views` y `App.vue` |
| 4 | ✅ | Variantes y estados en `/design-system`; `dist/` no contiene la ruta (búsqueda vacía) |
| 5 | ✅ | Icono + texto en los 8 estados; contraste mínimo 6,46:1 (cálculo WCAG); axe sin violaciones |
| 6 | ✅ | E2E: visible a 390 px con un solo `aria-current="page"`, oculta a 1440 px; tests unitarios |
| 7 | ✅ | `formatCLP(1500)` → `$1.500`, `formatCLP(0)` → `$0` (6 tests) |
| 8 | ✅ | E2E: `document.fonts.check` de las 3 familias y respuestas 200 desde el propio origen |
| 9 | ✅ | E2E: con `reducedMotion: 'reduce'` la transición es < 1 ms; sin ella, 150 ms |
| 10 | ✅ local | lint, typecheck, 59 tests unitarios, build y 17 E2E en verde; axe sin violaciones serias o críticas a 1920, 1440 y 390 px; sin scroll horizontal; consola limpia; las 7 rutas placeholder responden igual. CI: pendiente del PR |

**Capturas:** `docs/capturas/0A-1/` (`design-system-1920.png`, `-1440.png`, `-390.png`, `boton-foco.png`, `boton-hover.png`, `bottom-nav-390.png`).

**Medidas:** JS inicial 36,1 KB gz (meta < 200 KB) · CSS 5,9 KB gz · fuentes 74 KB.

**Bugs encontrados y corregidos en la iteración**
- `SkeletonBlock` circular ocupaba la mitad del ancho en una fila (la raíz tenía `w-full`): ahora es `shrink-0`.
- **Detectado por la CI (Linux):** a 390 px `InputField` desbordaba 35 px porque el ancho intrínseco del `<input>` (~20 caracteres) ensanchaba la grilla padre; en Windows no se veía. Corregido con `min-w-0` en el contenedor y `w-full` en el input (verificado a 320 px con inputs forzados a 60 caracteres). La prueba E2E ahora espera la carga real de las 3 fuentes y, si hay desborde, lista los elementos culpables.
- Vite 8 bloquea un segundo servidor de desarrollo del mismo proyecto: el servidor de Playwright usa `--bypass-lock` en el puerto 5199.

**Desviaciones y deuda**
- `AppButton` se convierte en enlace con la prop `to` (en lugar de `as`): un enlace del router siempre necesita destino. Deshabilitado o cargando se renderiza como `<button disabled>`.
- `KpiCard` usa Spline Sans Mono para el número (según la spec); el mockup usa Instrument Sans con `tabular-nums`.
- Los mockups usan ámbar y rojo claro fuera de los tokens; se resolvió con tokens y se propone **D-26**.
- Los tamaños por defecto de Tailwind (`text-3xl`…) se conservan porque las vistas placeholder los usan; se pueden anular cuando se reemplacen.
- `npm audit` (todo): 5 moderadas solo de desarrollo (`@vue/test-utils` → `js-beautify` → `minimatch`); producción sin hallazgos. El arreglo propuesto por npm baja `@vue/test-utils` a una versión anterior y no se aplica.
- Las clases que solo usa `/design-system` quedan en el CSS de producción (Tailwind escanea todo `src/`): unos KB, aceptable.
