import { COMMON_PASSWORDS } from './common-passwords.js'

/** Política de contraseña (STACK §7 + spec 0C-1, decisión 5.a). Sin reglas de composición (NIST). */
export const PASSWORD_MIN_CHARS = 8
/** bcrypt ignora lo que pasa de 72 bytes: se rechaza para que no haya contraseñas "recortadas". */
export const PASSWORD_MAX_BYTES = 72

/** Devuelve el motivo del rechazo o `null` si la contraseña cumple la política. */
export function passwordPolicyError(password: string, email: string): string | null {
  if ([...password].length < PASSWORD_MIN_CHARS) return `Debe tener al menos ${PASSWORD_MIN_CHARS} caracteres.`
  if (Buffer.byteLength(password, 'utf8') > PASSWORD_MAX_BYTES) {
    return 'Es demasiado larga (máximo 72 bytes; las tildes y emojis ocupan más de uno).'
  }
  const lower = password.toLowerCase()
  const normalizedEmail = email.trim().toLowerCase()
  const localPart = normalizedEmail.split('@')[0] ?? ''
  if (lower === normalizedEmail || (localPart.length > 0 && lower === localPart)) {
    return 'No puede ser igual a tu correo.'
  }
  if (COMMON_PASSWORDS.has(lower)) return 'Es una contraseña muy común. Elige otra menos predecible.'
  return null
}
