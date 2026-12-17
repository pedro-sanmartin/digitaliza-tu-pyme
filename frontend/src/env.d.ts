/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Base de la API (mismo origen; por defecto `/api/v1`). */
  readonly VITE_API_BASE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
