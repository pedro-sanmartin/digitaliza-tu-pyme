---
name: "DigitalizaTuPyme"
description: "Friendly, empowering light-mode design system for Chilean micro-entrepreneurs building their first online store."
---

## Overview

DigitalizaTuPyme is built for Chilean micro-entrepreneurs aged 25–55 with basic digital skills who want to launch an online store in 30 minutes without technical jargon. The visual language combines **Corporate Modern** clarity with warm, approachable proportions: generous white space, soft rounded corners, subtle ambient elevation, and plain-spoken Spanish copy.

- **Brand Personality:** Trustworthy, empowering, clear, and locally grounded.
- **Design Style:** Clean light-mode minimalism with friendly geometric surfaces, high-contrast typography, and clear visual hierarchy.

## Colors

The palette pairs a trustworthy Corporate Blue primary with an energetic Growth Green for primary calls to action, anchored on crisp White surfaces and Dark Gray text. Light Blue accents highlight supportive containers, badges, and key benefits without overwhelming the page.

- **Corporate Blue (`primary`):** Establishes institutional trust, headings, and secondary outlined actions.
- **Growth Green (`secondary`):** Signals progress and action; reserved for primary conversion buttons ("Crear mi tienda gratis", "Registrarme gratis") paired with deep forest text (`on-secondary`) for crisp WCAG AA contrast.
- **Light Blue (`accent`):** Softens icon containers and feature highlights while pairing with Corporate Blue (`on-accent`) for high legibility.
- **White & Dark Gray (`surface`, `on-surface`):** Keeps the page airy, readable, and approachable.

```yaml
colors:
  primary: "#1E3A8A"
  on-primary: "#FFFFFF"
  primary-container: "#DCE1FF"
  on-primary-container: "#00164E"
  secondary: "#10B981"
  on-secondary: "#002113"
  secondary-container: "#BEFFDB"
  on-secondary-container: "#002113"
  accent: "#DBEAFE"
  on-accent: "#1E3A8A"
  surface: "#FFFFFF"
  on-surface: "#1F2937"
  surface-container-low: "#FDFCFF"
  surface-container: "#F3F6FC"
  surface-container-high: "#EAF1FF"
  on-surface-variant: "#4B5563"
  outline: "#6D7888"
  outline-variant: "#D9E3F6"
  error: "#BA1A1A"
  on-error: "#FFFFFF"
```

## Typography

**Instrument Sans** brings clean, friendly authority to headlines and section titles, while **Poppins** provides warm, open letterforms for body copy, form labels, and buttons. **Spline Sans Mono** is reserved for occasional numeric or reference details. All headlines above 32px include a `-mobile` counterpart for comfortable reading on 390px screens.

```yaml
typography:
  titulo-principal:
    fontFamily: "Instrument Sans"
    fontSize: 48px
    fontWeight: 700
    lineHeight: 56px
    letterSpacing: -0.5px
  titulo-principal-mobile:
    fontFamily: "Instrument Sans"
    fontSize: 32px
    fontWeight: 700
    lineHeight: 40px
    letterSpacing: -0.25px
  subtitulo:
    fontFamily: "Instrument Sans"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 44px
    letterSpacing: -0.25px
  subtitulo-mobile:
    fontFamily: "Instrument Sans"
    fontSize: 26px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.15px
  headline-md:
    fontFamily: "Instrument Sans"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: 0px
  title-lg:
    fontFamily: "Instrument Sans"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 28px
    letterSpacing: 0px
  title-md:
    fontFamily: "Poppins"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: 0px
  body-lg:
    fontFamily: "Poppins"
    fontSize: 18px
    fontWeight: 400
    lineHeight: 28px
    letterSpacing: 0px
  body-md:
    fontFamily: "Poppins"
    fontSize: 16px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Poppins"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Poppins"
    fontSize: 16px
    fontWeight: 600
    lineHeight: 24px
    letterSpacing: 0px
  label-md:
    fontFamily: "Poppins"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-sm:
    fontFamily: "Poppins"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.2px
  mono-sm:
    fontFamily: "Spline Sans Mono"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
```

## Layout & Spacing

The layout uses a **Mobile-First Fluid Grid** on phones (`390px`, single-column stack with 20px–24px horizontal padding) and expands to a **Fixed-Max-Width Container** (`max-w-6xl`, up to 12 columns) on tablet and desktop viewports for the public pages (landing, legal pages and storefront). The app panels (store and support) are **full-width** on desktop: only the 32px side padding, no centered max-width container, so tables and cards use the whole screen (iteration 5A-2). Spacing follows a consistent 4px/8px base step so cards, form fields, and sections breathe generously.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section-sm: 48px
  section-lg: 80px
  page-margin: 20px
```

## Elevation & Depth

Hierarchy relies on **tonal surface contrast** and **soft ambient shadows** rather than heavy borders. Cards and the registration panel rest on `surface` (`#FFFFFF`) over `surface-container` (`#F3F6FC`) or `surface-container-low` (`#FDFCFF`) sections, with gentle, low-opacity blue-tinted shadows (`shadow-sm` / `shadow-md`) and subtle 1px `outline-variant` borders where needed for form inputs and outlined buttons.

## Shapes

Generous, friendly corner radii soften every interactive element and container. Buttons and form inputs use `md` (`12px`) for an approachable, modern touch target; feature cards and the registration card use `lg` (`16px`) or `xl` (`24px`); badges and icon pills use `full` (`9999px`) or `md` (`12px`).

```yaml
rounded:
  sm: 8px
  DEFAULT: 12px
  md: 12px
  lg: 16px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Interactions feel responsive and calm. Hover and focus transitions on buttons and links complete in 150ms with `ease-out`. Nothing loops or bounces distractingly, and all motion respects `prefers-reduced-motion`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 250ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
```

## Voice & Content Strategy

- **Tone of voice:** Warm, encouraging, and jargon-free Chilean Spanish. Speak directly using "tú" (e.g., "Crea tu tienda", "Sin conocimientos técnicos"). Avoid terms like "e-commerce", "SaaS", "hosting", or "deploy".
- **Capitalisation:** Sentence case for all headings, buttons, and form labels.
- **Button labels:** Clear action verbs naming the benefit ("Crear mi tienda gratis", "Ver cómo funciona", "Registrarme gratis").
- **Form & error copy:** Plain, helpful guidance in Spanish with clear next steps.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
