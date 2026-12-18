import type { Logger } from 'pino'
import { HttpError } from '../http/problem.js'
import {
  IMAGE_FORMATS,
  IMAGE_MAX_BYTES,
  ImageStorageUnavailable,
  publicIdFromUrl,
  storedPublicId,
  type ImageStorage,
} from './image-storage.js'

/** Mensajes de la spec 2A-1 (alcance 7–9). */
export const IMAGES_UNAVAILABLE = 'Las fotos todavía no están disponibles. Intenta más tarde.'
const CLOUDINARY_DOWN = 'No pudimos revisar la foto en este momento. Intenta de nuevo en unos minutos.'

const invalidImage = (message: string) => new HttpError(422, 'Revisa la foto.', [{ path: 'imageUrl', message, code: 'custom' }])

/**
 * Verifica una URL de imagen antes de guardarla (alcance 8): nube configurada, carpeta de la tienda,
 * formato permitido y, consultando Cloudinary, que exista y no pase de 5 MB.
 */
export async function verifyImageUrl(images: ImageStorage | null, url: string, storeId: string): Promise<void> {
  if (!images) throw new HttpError(503, IMAGES_UNAVAILABLE)
  const publicId = publicIdFromUrl(url, images.cloudName, storeId)
  if (!publicId) throw invalidImage('La foto debe subirse desde tu panel (JPG, PNG o WebP).')

  let stored
  try {
    stored = await images.describe(publicId)
  } catch (error) {
    if (error instanceof ImageStorageUnavailable) throw new HttpError(503, CLOUDINARY_DOWN)
    throw error
  }
  if (!stored) throw invalidImage('No encontramos la foto. Vuelve a subirla.')
  if (!(IMAGE_FORMATS as readonly string[]).includes(stored.format.toLowerCase())) {
    throw invalidImage('La foto debe ser JPG, PNG o WebP.')
  }
  if (stored.bytes > IMAGE_MAX_BYTES) throw invalidImage('La foto pesa más de 5 MB. Elige una más liviana.')
}

/**
 * Borra una imagen que ya no se usa, después de confirmar el cambio en la BD (alcance 9). Si
 * Cloudinary falla, el cambio se mantiene y queda un aviso en el log (sin la URL ni datos personales).
 */
export async function discardImage(
  images: ImageStorage | null,
  url: string | null,
  logger: Logger,
  context: { productId: string },
): Promise<void> {
  const publicId = storedPublicId(url)
  if (!images || !publicId) return
  try {
    await images.destroy(publicId)
  } catch (error) {
    logger.warn({ productId: context.productId, err: error instanceof Error ? error.message : 'desconocido' }, 'No se pudo borrar una foto en Cloudinary')
  }
}
