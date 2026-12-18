import { z } from 'zod'

/** Contrato de `POST /api/v1/uploads/signature` (spec 2A-1, alcance 7; D-05). */

export const UploadSignatureSchema = z
  .object({
    cloudName: z.string(),
    apiKey: z.string().meta({ description: 'Clave pública de Cloudinary (no es el secreto).' }),
    timestamp: z.number().int().meta({ description: 'Segundos Unix; Cloudinary rechaza firmas de más de 1 hora.' }),
    signature: z.string().meta({ description: 'SHA-1 de `allowed_formats`, `folder` y `timestamp` más el secreto.' }),
    folder: z.string().meta({ example: 'digitalizatupyme/<id de la tienda>' }),
    allowedFormats: z.string().meta({ example: 'jpg,png,webp' }),
    maxBytes: z.number().int().meta({ example: 5_242_880 }),
    uploadUrl: z.url(),
  })
  .meta({ id: 'UploadSignature' })
