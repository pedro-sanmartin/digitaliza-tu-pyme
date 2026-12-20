import type { Prisma } from '../../generated/prisma/client.js'

/** Lecturas públicas de la vitrina (spec 3B-1): solo tiendas visibles y productos publicados. */

export interface StorefrontProductRow {
  id: string
  name: string
  description: string | null
  priceClp: number
  imageUrl: string | null
  categoryId: number | null
  available: boolean
}

export class StorefrontRepository {
  constructor(private readonly tx: Prisma.TransactionClient) {}

  /** Decisión 2: tienda activa, onboarding completo y usuario activo. */
  visibleStore(slug: string) {
    return this.tx.store.findFirst({
      where: { slug, active: true, onboardingStatus: 'completo', user: { active: true } },
      select: {
        id: true,
        name: true,
        slug: true,
        category: true,
        description: true,
        logoUrl: true,
        primaryColor: true,
        secondaryColor: true,
        paymentMethods: true,
        user: { select: { phone: true } },
      },
    })
  }

  categories(storeId: string): Promise<{ id: number; name: string }[]> {
    return this.tx.$queryRaw`
      SELECT c.id, c.nombre AS "name" FROM categorias c
      WHERE c.tienda_id = ${storeId}::uuid
        AND EXISTS (SELECT 1 FROM productos p WHERE p.categoria_id = c.id AND p.publicado)
      ORDER BY c.nombre, c.id`
  }

  /** Sin fila de inventario cuenta como agotado. */
  products(storeId: string): Promise<StorefrontProductRow[]> {
    return this.tx.$queryRaw`
      SELECT p.id, p.nombre AS "name", p.descripcion AS "description", p.precio_clp AS "priceClp",
             p.imagen_url AS "imageUrl", p.categoria_id AS "categoryId",
             coalesce(i.stock_actual, 0) > 0 AS "available"
      FROM productos p LEFT JOIN inventarios i ON i.producto_id = p.id
      WHERE p.tienda_id = ${storeId}::uuid AND p.publicado
      ORDER BY p.nombre, p.id`
  }
}
