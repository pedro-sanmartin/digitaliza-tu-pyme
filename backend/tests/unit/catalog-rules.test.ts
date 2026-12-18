import { describe, expect, it, vi } from 'vitest'
import { normalizeSearch } from '../../src/modules/products/products.repository.js'
import {
  CreateProductBodySchema,
  ListProductsQuerySchema,
  UpdateProductBodySchema,
  stockStatus,
} from '../../src/modules/products/products.schemas.js'
import {
  IMAGE_MAX_BYTES,
  ImageStorageUnavailable,
  cloudinarySignature,
  createCloudinaryStorage,
  publicIdFromUrl,
  storeFolder,
  storedPublicId,
} from '../../src/shared/images/image-storage.js'

/** Reglas puras de la spec 2A-1 (plan de pruebas: unitarias). */

const STORE = '6f1c2b8e-4d3a-4f6b-9a7e-1c2d3e4f5a6b'
const url = (path: string, cloud = 'demo-nube') => `https://res.cloudinary.com/${cloud}/image/upload/v1712345678/${path}`

describe('estado del stock (RB-03)', () => {
  it.each([
    [0, 0, 'agotado'],
    [0, 5, 'agotado'],
    [3, 5, 'stock_bajo'],
    [5, 5, 'stock_bajo'],
    [6, 5, 'disponible'],
    [1, 0, 'disponible'],
  ] as const)('stock %i con mínimo %i → %s', (current, minimum, status) => {
    expect(stockStatus(current, minimum)).toBe(status)
  })
})

describe('firma de Cloudinary', () => {
  it('coincide con el ejemplo de la documentación de Cloudinary', () => {
    expect(
      cloudinarySignature(
        { timestamp: 1315060510, public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' },
        'abcd',
      ),
    ).toBe('bfd09f95f331f558cbd1320e67aa8d488770583e')
  })

  it('la firma de subida fija carpeta y formatos, y no expone el secreto', () => {
    const storage = createCloudinaryStorage({ cloudName: 'demo-nube', apiKey: '1234', apiSecret: 'secreto-de-prueba' })
    const signed = storage.signUpload(storeFolder(STORE), 1_700_000_000)
    expect(signed).toEqual({
      cloudName: 'demo-nube',
      apiKey: '1234',
      timestamp: 1_700_000_000,
      signature: cloudinarySignature(
        { allowed_formats: 'jpg,png,webp', folder: `digitalizatupyme/${STORE}`, timestamp: 1_700_000_000 },
        'secreto-de-prueba',
      ),
      folder: `digitalizatupyme/${STORE}`,
      allowedFormats: 'jpg,png,webp',
      maxBytes: IMAGE_MAX_BYTES,
      uploadUrl: 'https://api.cloudinary.com/v1_1/demo-nube/image/upload',
    })
    expect(JSON.stringify(signed)).not.toContain('secreto-de-prueba')
  })
})

describe('URL de la imagen', () => {
  it('acepta la carpeta de la tienda en la nube configurada', () => {
    expect(publicIdFromUrl(url(`digitalizatupyme/${STORE}/marraqueta_x1.webp`), 'demo-nube', STORE)).toBe(
      `digitalizatupyme/${STORE}/marraqueta_x1`,
    )
    expect(publicIdFromUrl(url(`digitalizatupyme/${STORE}/foto.JPG`), 'demo-nube', STORE)).toBeNull()
    expect(publicIdFromUrl(url(`digitalizatupyme/${STORE}/foto.jpeg`), 'demo-nube', STORE)).not.toBeNull()
  })

  it.each([
    ['otra nube', url(`digitalizatupyme/${STORE}/foto.png`, 'otra-nube')],
    ['otra tienda', url('digitalizatupyme/00000000-0000-4000-8000-000000000000/foto.png')],
    ['fuera de la carpeta', url('foto.png')],
    ['subcarpeta', url(`digitalizatupyme/${STORE}/a/foto.png`)],
    ['formato no permitido', url(`digitalizatupyme/${STORE}/foto.gif`)],
    ['con transformación', `https://res.cloudinary.com/demo-nube/image/upload/w_100/v1/digitalizatupyme/${STORE}/foto.png`],
    ['http', url(`digitalizatupyme/${STORE}/foto.png`).replace('https', 'http')],
    ['otro dominio', `https://evil.example/demo-nube/image/upload/v1/digitalizatupyme/${STORE}/foto.png`],
    ['con query', `${url(`digitalizatupyme/${STORE}/foto.png`)}?x=1`],
  ])('rechaza %s', (_case, value) => {
    expect(publicIdFromUrl(value, 'demo-nube', STORE)).toBeNull()
  })

  it('obtiene el public_id de una URL guardada', () => {
    expect(storedPublicId(url(`digitalizatupyme/${STORE}/foto.png`))).toBe(`digitalizatupyme/${STORE}/foto`)
    expect(storedPublicId(null)).toBeNull()
    expect(storedPublicId('https://ejemplo.cl/foto.png')).toBeNull()
  })
})

describe('cliente de Cloudinary', () => {
  const build = (response: () => Response | Promise<Response>) => {
    const fetchImpl = vi.fn<typeof fetch>(async () => response())
    return { fetchImpl, storage: createCloudinaryStorage({ cloudName: 'demo-nube', apiKey: 'k', apiSecret: 's', fetchImpl }) }
  }

  it('describe devuelve tamaño y formato, o null si no existe', async () => {
    const found = build(() => Response.json({ bytes: 1234, format: 'png', secret: 'no se usa' }))
    expect(await found.storage.describe(`digitalizatupyme/${STORE}/foto`)).toEqual({ bytes: 1234, format: 'png' })
    const [calledUrl, init] = found.fetchImpl.mock.calls[0] ?? []
    expect(calledUrl).toBe(`https://api.cloudinary.com/v1_1/demo-nube/resources/image/upload/digitalizatupyme/${STORE}/foto`)
    expect(new Headers(init?.headers).get('authorization')).toBe(`Basic ${Buffer.from('k:s').toString('base64')}`)

    expect(await build(() => new Response(null, { status: 404 })).storage.describe('x')).toBeNull()
  })

  it('un error o una caída de Cloudinary se informa como no disponible', async () => {
    await expect(build(() => new Response(null, { status: 500 })).storage.describe('x')).rejects.toBeInstanceOf(
      ImageStorageUnavailable,
    )
    await expect(build(() => Response.json({ bytes: 'mucho' })).storage.describe('x')).rejects.toBeInstanceOf(
      ImageStorageUnavailable,
    )
    await expect(
      build(() => {
        throw new TypeError('fetch failed')
      }).storage.describe('x'),
    ).rejects.toBeInstanceOf(ImageStorageUnavailable)
  })

  it('destroy firma public_id y timestamp', async () => {
    const { fetchImpl, storage } = build(() => Response.json({ result: 'ok' }))
    await storage.destroy('carpeta/foto')
    const [calledUrl, init] = fetchImpl.mock.calls[0] ?? []
    expect(calledUrl).toBe('https://api.cloudinary.com/v1_1/demo-nube/image/destroy')
    const form = new URLSearchParams(String(init?.body))
    expect(form.get('public_id')).toBe('carpeta/foto')
    expect(form.get('signature')).toBe(
      cloudinarySignature({ public_id: 'carpeta/foto', timestamp: Number(form.get('timestamp')) }, 's'),
    )
  })
})

describe('parámetros y cuerpos del catálogo', () => {
  it('la lista tiene valores por defecto y valida cada parámetro', () => {
    expect(ListProductsQuerySchema.parse({})).toEqual({ pagina: 1, filtro: 'todos' })
    expect(ListProductsQuerySchema.parse({ pagina: '3', categoria: '7', buscar: '  pan ' })).toEqual({
      pagina: 3,
      filtro: 'todos',
      categoria: 7,
      buscar: 'pan',
    })
    expect(ListProductsQuerySchema.parse({ categoria: 'sin', filtro: 'mas_vendidos' })).toMatchObject({
      categoria: 'sin',
      filtro: 'mas_vendidos',
    })
    for (const query of [{ pagina: '0' }, { pagina: '1.5' }, { filtro: 'raro' }, { categoria: 'x' }, { orden: 'nombre' }]) {
      expect(ListProductsQuerySchema.safeParse(query).success, JSON.stringify(query)).toBe(false)
    }
  })

  it('precio negativo o con decimales se rechaza (RB-07); textos vacíos quedan en null', () => {
    const base = { name: 'Marraqueta', priceClp: 2500, stock: 1 }
    expect(CreateProductBodySchema.safeParse({ ...base, priceClp: -1 }).success).toBe(false)
    expect(CreateProductBodySchema.safeParse({ ...base, priceClp: 10.5 }).success).toBe(false)
    expect(CreateProductBodySchema.parse({ ...base, sku: '  ', description: '' })).toMatchObject({ sku: null, description: null })
  })

  it('la edición exige al menos un campo y no acepta stock', () => {
    expect(UpdateProductBodySchema.safeParse({}).success).toBe(false)
    expect(UpdateProductBodySchema.safeParse({ stock: 3 }).success).toBe(false)
    expect(UpdateProductBodySchema.parse({ imageUrl: null })).toEqual({ imageUrl: null })
  })

  it('la búsqueda se normaliza sin mayúsculas ni tildes', () => {
    expect(normalizeSearch('Pañuelo ÁCIDO')).toBe('panuelo acido')
  })
})
