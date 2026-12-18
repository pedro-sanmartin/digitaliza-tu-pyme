import type { UploadSignature } from '../api/catalog.api'

/**
 * Fotos de producto (spec 2A-2, alcance 5; D-05): se revisan en el navegador y se suben directo a
 * Cloudinary con la firma de `POST /uploads/signature`. El servidor vuelve a verificar la URL al guardar.
 */

export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const
export const IMAGE_ACCEPT = IMAGE_TYPES.join(',')
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024

/** Mensaje legible si el archivo no se puede usar; `null` si está bien. */
export function checkImageFile(file: Pick<File, 'type' | 'size'>): string | null {
  if (!(IMAGE_TYPES as readonly string[]).includes(file.type)) return 'La foto debe ser JPG, PNG o WebP.'
  if (file.size > IMAGE_MAX_BYTES) return 'La foto pesa más de 5 MB. Elige una más liviana.'
  if (file.size === 0) return 'El archivo está vacío. Elige otra foto.'
  return null
}

export class ImageUploadError extends Error {
  constructor(message = 'No pudimos subir la foto. Revisa tu conexión e intenta de nuevo.') {
    super(message)
    this.name = 'ImageUploadError'
  }
}

/** Sube el archivo con la firma y devuelve la URL segura que entrega Cloudinary. */
export async function uploadImage(
  file: File,
  signature: UploadSignature,
  fetchImpl: typeof fetch = (input, init) => globalThis.fetch(input, init),
): Promise<string> {
  const form = new FormData()
  form.set('file', file)
  form.set('api_key', signature.apiKey)
  form.set('timestamp', String(signature.timestamp))
  form.set('signature', signature.signature)
  form.set('folder', signature.folder)
  form.set('allowed_formats', signature.allowedFormats)

  let response: Response
  try {
    response = await fetchImpl(signature.uploadUrl, { method: 'POST', body: form })
  } catch {
    throw new ImageUploadError()
  }
  if (!response.ok) {
    throw new ImageUploadError(
      response.status === 400
        ? 'Cloudinary no aceptó la foto. Prueba con otra en JPG, PNG o WebP.'
        : 'No pudimos subir la foto. Intenta de nuevo en unos minutos.',
    )
  }
  const body = (await response.json().catch(() => ({}))) as { secure_url?: unknown }
  if (typeof body.secure_url !== 'string') throw new ImageUploadError()
  return body.secure_url
}
