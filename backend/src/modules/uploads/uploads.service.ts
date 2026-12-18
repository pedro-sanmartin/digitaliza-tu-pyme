import type { PrismaClient } from '../../generated/prisma/client.js'
import type { Actor } from '../../shared/auth/actor.js'
import type { Clock } from '../../shared/clock.js'
import { HttpError } from '../../shared/http/problem.js'
import { storeFolder, type ImageStorage, type UploadSignature } from '../../shared/images/image-storage.js'
import { IMAGES_UNAVAILABLE } from '../../shared/images/image-verifier.js'

/** Firma de subida a Cloudinary (spec 2A-1, alcance 7; D-05). */
export class UploadsService {
  constructor(
    private readonly db: PrismaClient,
    private readonly images: ImageStorage | null,
    private readonly clock: Clock,
  ) {}

  async signature(actor: Actor): Promise<UploadSignature> {
    if (!this.images) throw new HttpError(503, IMAGES_UNAVAILABLE)
    const store = await this.db.store.findUnique({ where: { userId: actor.userId }, select: { id: true } })
    if (!store) throw new HttpError(409, 'Crea tu tienda antes de subir fotos.')
    const timestamp = Math.floor(this.clock().getTime() / 1000)
    return this.images.signUpload(storeFolder(store.id), timestamp)
  }
}
