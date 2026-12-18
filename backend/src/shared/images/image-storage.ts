import { createHash } from 'node:crypto'

/**
 * Fotos de producto en Cloudinary (D-05; STACK §9; spec 2A-1, alcance 7–9). El navegador sube directo
 * con una firma de corta vida; el servidor nunca recibe el archivo. Cliente propio con `fetch` y
 * `node:crypto` (sin SDK). El secreto nunca sale de este módulo ni se registra.
 */

export const IMAGE_FORMATS = ['jpg', 'png', 'webp'] as const
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024
const ROOT_FOLDER = 'digitalizatupyme'

export interface UploadSignature {
  cloudName: string
  apiKey: string
  timestamp: number
  signature: string
  folder: string
  allowedFormats: string
  maxBytes: number
  uploadUrl: string
}

export interface StoredImage {
  bytes: number
  format: string
}

/** Cloudinary no respondió o respondió un error inesperado. */
export class ImageStorageUnavailable extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImageStorageUnavailable'
  }
}

export interface ImageStorage {
  readonly cloudName: string
  signUpload(folder: string, timestamp: number): UploadSignature
  /** Tamaño y formato de una imagen subida; `null` si no existe. */
  describe(publicId: string): Promise<StoredImage | null>
  destroy(publicId: string): Promise<void>
}

export const storeFolder = (storeId: string): string => `${ROOT_FOLDER}/${storeId}`

/**
 * Firma de Cloudinary: parámetros ordenados por nombre (`a=1&b=2`) seguidos del secreto, en SHA-1.
 * https://cloudinary.com/documentation/authentication_signatures
 */
export function cloudinarySignature(params: Record<string, string | number>, secret: string): string {
  const payload = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&')
  return createHash('sha1').update(payload + secret).digest('hex')
}

/**
 * Valida que la URL sea de la nube configurada, de la carpeta de la tienda y de un formato permitido.
 * Devuelve el `public_id` (carpeta + nombre, sin extensión) o `null`.
 */
export function publicIdFromUrl(url: string, cloudName: string, storeId: string): string | null {
  const escaped = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const pattern = new RegExp(
    `^https://res\\.cloudinary\\.com/${escaped(cloudName)}/image/upload/v\\d+/(${escaped(storeFolder(storeId))}/[A-Za-z0-9_-]{1,100})\\.(jpg|jpeg|png|webp)$`,
  )
  return pattern.exec(url)?.[1] ?? null
}

/** `public_id` de una URL ya guardada (para borrarla), sin volver a validar la carpeta. */
export function storedPublicId(url: string | null): string | null {
  if (!url) return null
  return /\/image\/upload\/v\d+\/(.+)\.[a-z]+$/i.exec(url)?.[1] ?? null
}

export interface CloudinaryConfig {
  cloudName: string
  apiKey: string
  apiSecret: string
  fetchImpl?: typeof fetch
}

export function createCloudinaryStorage(config: CloudinaryConfig): ImageStorage {
  const fetchImpl = config.fetchImpl ?? ((input, init) => globalThis.fetch(input, init))
  const api = `https://api.cloudinary.com/v1_1/${config.cloudName}`
  const basicAuth = `Basic ${Buffer.from(`${config.apiKey}:${config.apiSecret}`).toString('base64')}`

  async function call(url: string, init: RequestInit): Promise<Response> {
    try {
      return await fetchImpl(url, { ...init, signal: AbortSignal.timeout(10_000) })
    } catch {
      throw new ImageStorageUnavailable('Cloudinary no respondió')
    }
  }

  return {
    cloudName: config.cloudName,

    signUpload(folder, timestamp) {
      const allowedFormats = IMAGE_FORMATS.join(',')
      return {
        cloudName: config.cloudName,
        apiKey: config.apiKey,
        timestamp,
        signature: cloudinarySignature({ allowed_formats: allowedFormats, folder, timestamp }, config.apiSecret),
        folder,
        allowedFormats,
        maxBytes: IMAGE_MAX_BYTES,
        uploadUrl: `${api}/image/upload`,
      }
    },

    async describe(publicId) {
      const response = await call(`${api}/resources/image/upload/${publicId.split('/').map(encodeURIComponent).join('/')}`, {
        headers: { authorization: basicAuth },
      })
      if (response.status === 404) return null
      if (!response.ok) throw new ImageStorageUnavailable(`Cloudinary respondió ${response.status}`)
      const body = (await response.json()) as { bytes?: unknown; format?: unknown }
      if (typeof body.bytes !== 'number' || typeof body.format !== 'string') {
        throw new ImageStorageUnavailable('Respuesta inesperada de Cloudinary')
      }
      return { bytes: body.bytes, format: body.format }
    },

    async destroy(publicId) {
      const timestamp = Math.floor(Date.now() / 1000)
      const form = new URLSearchParams({
        public_id: publicId,
        timestamp: String(timestamp),
        api_key: config.apiKey,
        signature: cloudinarySignature({ public_id: publicId, timestamp }, config.apiSecret),
      })
      const response = await call(`${api}/image/destroy`, { method: 'POST', body: form })
      if (!response.ok) throw new ImageStorageUnavailable(`Cloudinary respondió ${response.status}`)
    },
  }
}
