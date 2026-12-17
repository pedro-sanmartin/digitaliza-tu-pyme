/** Tiempo máximo para considerar que la BD responde (spec 0B-1, alcance 7). */
export const READY_TIMEOUT_MS = 2_000

export type DatabasePing = () => Promise<unknown>

/** Devuelve `true` si el ping a la BD termina sin error antes del plazo. */
export async function isDatabaseReady(ping: DatabasePing, timeoutMs: number = READY_TIMEOUT_MS): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), timeoutMs)
  })
  try {
    return await Promise.race([ping().then(() => true as const), timeout])
  } catch {
    return false
  } finally {
    clearTimeout(timer)
  }
}
