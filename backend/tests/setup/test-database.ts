/**
 * BD de las pruebas de integración: siempre aparte de la de desarrollo.
 * Local: `digitalizatupyme_test` del docker compose (puerto 5433). CI: `TEST_DATABASE_URL`.
 */
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ?? 'postgresql://postgres:postgres@localhost:5433/digitalizatupyme_test?schema=public'
