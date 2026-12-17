/**
 * Bloqueo progresivo del login por cuenta (spec 0C-1, decisión 3.a): tras 5 fallos seguidos,
 * 1 min; luego 5, 15 y 30 min como máximo. Un login correcto reinicia el contador.
 */
export const LOCKOUT_THRESHOLD = 5
const LOCKOUT_MINUTES = [1, 5, 15] as const
const MAX_LOCKOUT_MINUTES = 30

/** Minutos de bloqueo tras acumular `failedLogins` fallos seguidos (0 = sin bloqueo). */
export function lockoutMinutes(failedLogins: number): number {
  if (failedLogins < LOCKOUT_THRESHOLD) return 0
  return LOCKOUT_MINUTES[failedLogins - LOCKOUT_THRESHOLD] ?? MAX_LOCKOUT_MINUTES
}

/** Segundos que faltan para que termine el bloqueo (0 si no hay bloqueo vigente). */
export function lockRemainingSeconds(lockedUntil: Date | null, now: Date): number {
  if (!lockedUntil) return 0
  return Math.max(0, Math.ceil((lockedUntil.getTime() - now.getTime()) / 1000))
}
