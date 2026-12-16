# ADR-0003 — Tailwind CSS v4 con design system propio (sin librería de componentes)
**Estado:** Propuesta · **Fecha:** 2026-12-16 · **Aprobó:** pendiente (Pedro San Martín)

## Contexto
Existe un design system propio y cerrado (`docs/design-system/digitalizatupyme_design_system.md`): colores, tipografías Instrument Sans, Poppins y Spline Sans Mono, escala tipográfica, radios, espaciado y motion. Los 7 mockups de Stitch ya están escritos con clases de Tailwind. El estándar pide una sola librería de componentes, tokens de diseño y ningún color suelto. El entregable fija metas de rendimiento (Lighthouse > 90, bundle < 200 KB gz, carga < 3 s en 4G).

## Opciones consideradas
1. **Tailwind CSS v4 + componentes propios** en `frontend/src/shared/ui/`, con tokens en `@theme`.
2. **shadcn-vue** (componentes copiados sobre Reka UI + Tailwind).
3. **Librería completa** (HeroUI, PrimeVue, Vuetify) con su propio tema.

## Decisión
Opción 1: **Tailwind v4 con los tokens del design system en `@theme`** y un set pequeño de componentes propios (Button, Card, InputField, Badge, StatusChip, KpiCard, BottomNav, Modal y estados), construidos en la iteración 0A-1. **`shared/ui` es la única librería de componentes del proyecto.**

## Motivos
- **Fidelidad al diseño:** los mockups ya usan Tailwind, así que traducirlos es directo. Adaptar el tema de una librería de terceros a este design system costaría más que construir unos 10 componentes.
- **Rendimiento:** sin runtime CSS ni componentes que no se usan; ayuda a la meta de < 200 KB gz.
- **Una sola fuente de tokens:** `@theme` genera las utilidades (`bg-primary`, `rounded-lg`, `font-titulo`) y prohíbe valores sueltos por convención y revisión.
- **Ecosistema Vue:** HeroUI es para React. shadcn-vue y Reka UI son válidos, pero suman una capa de *headless* y estilos por defecto que habría que reescribir.

## Consecuencias
- **Beneficios:** control total del look, menos dependencias y bundle chico.
- **Costos:** la accesibilidad de los componentes complejos (modal con trampa de foco, select y tabs) es responsabilidad propia. Se verifican con axe y teclado en cada iteración con UI.
- **Riesgos:** deriva de estilos si se usan clases arbitrarias. Mitigación: regla en `.cursorrules` (sin `[#hex]` ni valores arbitrarios repetidos) y la página `/design-system` como referencia viva. Si un componente complejo (p. ej. un selector de fechas) supera lo razonable, se evaluará Reka UI con un nuevo ADR.
