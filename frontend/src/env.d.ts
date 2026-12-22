/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base de la API (mismo origen; por defecto `/api/v1`). */
  readonly VITE_API_BASE_URL?: string
  /** Footer público (1A-1, decisión 3.a): sin valor, el enlace no se muestra. */
  readonly VITE_CONTACT_EMAIL?: string
  /** Número de WhatsApp de soporte en formato internacional, p. ej. +56 9 1234 5678. */
  readonly VITE_SUPPORT_WHATSAPP?: string
  readonly VITE_INSTAGRAM_URL?: string
  readonly VITE_FACEBOOK_URL?: string
  /** Sentry del navegador (spec 5B-1): vacío = desactivado y sin cargar el SDK. */
  readonly VITE_SENTRY_DSN?: string
  /** Google Analytics 4 (spec 5B-1): vacío = sin banner de cookies ni scripts de Google. */
  readonly VITE_GA_MEASUREMENT_ID?: string
  /** Commit desplegado: Vercel lo expone solo con "Automatically expose System Environment Variables". */
  readonly VITE_VERCEL_GIT_COMMIT_SHA?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
