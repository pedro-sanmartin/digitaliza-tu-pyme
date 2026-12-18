import { describe, expect, it, vi } from 'vitest'
import { listQuery, type Product, type UploadSignature } from '../api/catalog.api'
import { ImageUploadError, IMAGE_MAX_BYTES, checkImageFile, uploadImage } from './image-upload'
import { DEFAULT_PARAMS, hasActiveFilters, paramsFromQuery, queryFromParams } from './list-params'
import { changedFields, emptyProductForm, formFromProduct, validateProductForm } from './product-form'

describe('parámetros de la lista en la URL (criterio 1)', () => {
  it('lee la URL con valores por defecto y tolera valores inválidos', () => {
    expect(paramsFromQuery({})).toEqual(DEFAULT_PARAMS)
    expect(paramsFromQuery({ pagina: '3', buscar: ' pan ', filtro: 'agotado', categoria: '7' })).toEqual({
      pagina: 3,
      buscar: 'pan',
      filtro: 'agotado',
      categoria: '7',
    })
    expect(paramsFromQuery({ pagina: '-2', filtro: 'raro', categoria: 'x' })).toEqual(DEFAULT_PARAMS)
    expect(paramsFromQuery({ pagina: '1.5', categoria: 'sin' })).toMatchObject({ pagina: 1, categoria: 'sin' })
    expect(paramsFromQuery({ buscar: ['uno', 'dos'] })).toMatchObject({ buscar: 'uno' })
  })

  it('escribe una URL corta (sin valores por defecto) que se puede volver a leer', () => {
    expect(queryFromParams(DEFAULT_PARAMS)).toEqual({})
    const params = { pagina: 2, buscar: 'café', filtro: 'mas_vendidos' as const, categoria: 'sin' }
    const query = queryFromParams(params)
    expect(query).toEqual({ pagina: '2', buscar: 'café', filtro: 'mas_vendidos', categoria: 'sin' })
    expect(paramsFromQuery(query as Record<string, string>)).toEqual(params)
    expect(listQuery(params)).toBe('?pagina=2&buscar=caf%C3%A9&filtro=mas_vendidos&categoria=sin')
    expect(listQuery(DEFAULT_PARAMS)).toBe('')
  })

  it('sabe si hay filtros activos (la página sola no cuenta)', () => {
    expect(hasActiveFilters({ ...DEFAULT_PARAMS, pagina: 4 })).toBe(false)
    expect(hasActiveFilters({ ...DEFAULT_PARAMS, categoria: '2' })).toBe(true)
  })
})

describe('formulario del producto (criterio 3)', () => {
  const valid = { ...emptyProductForm(), name: ' Marraqueta ', price: '2.500', stock: '10', sku: ' ', description: '' }

  it('convierte el formulario en los datos de la API', () => {
    const { errors, value } = validateProductForm({ ...valid, categoryId: '4' }, 'create')
    expect(errors).toEqual({})
    expect(value).toEqual({
      fields: { name: 'Marraqueta', description: null, priceClp: 2500, sku: null, categoryId: 4, published: true },
      stock: 10,
      minimumStock: 0,
    })
  })

  it.each(['-100', '10,5', '10.5', 'mil'])('rechaza el precio "%s" (RB-07)', (price) => {
    expect(validateProductForm({ ...valid, price }, 'create').errors.price).toBeDefined()
  })

  it('exige nombre, precio y stock al crear; al editar no valida el stock', () => {
    const { errors } = validateProductForm({ ...emptyProductForm(), minimumStock: '' }, 'create')
    expect(Object.keys(errors).sort()).toEqual(['minimumStock', 'name', 'price', 'stock'])
    expect(validateProductForm({ ...valid, stock: '' }, 'edit').errors).toEqual({})
  })

  it('el PATCH envía solo los campos que cambiaron', () => {
    const product: Product = {
      id: 'p-1',
      name: 'Marraqueta',
      sku: null,
      priceClp: 2500,
      imageUrl: null,
      published: true,
      category: null,
      categoryId: null,
      description: null,
      stock: { current: 10, minimum: 2, status: 'disponible' },
      soldLast30Days: 0,
      hasSales: false,
      createdAt: '',
      updatedAt: '',
    }
    const form = formFromProduct(product)
    expect(form).toMatchObject({ price: '2500', stock: '10', minimumStock: '2', categoryId: '' })
    const { value } = validateProductForm({ ...form, price: '2.800' }, 'edit')
    if (!value) throw new Error('el formulario debería ser válido')
    expect(changedFields(product, { ...value.fields, imageUrl: null })).toEqual({ priceClp: 2800 })
  })
})

describe('fotos (criterio 7)', () => {
  it('acepta JPG, PNG y WebP de hasta 5 MB', () => {
    expect(checkImageFile({ type: 'image/webp', size: 1000 })).toBeNull()
    expect(checkImageFile({ type: 'image/gif', size: 1000 })).toBe('La foto debe ser JPG, PNG o WebP.')
    expect(checkImageFile({ type: 'image/png', size: IMAGE_MAX_BYTES + 1 })).toBe('La foto pesa más de 5 MB. Elige una más liviana.')
    expect(checkImageFile({ type: 'image/jpeg', size: 0 })).not.toBeNull()
  })

  const signature: UploadSignature = {
    cloudName: 'nube',
    apiKey: '123',
    timestamp: 1700000000,
    signature: 'abc',
    folder: 'digitalizatupyme/tienda',
    allowedFormats: 'jpg,png,webp',
    maxBytes: IMAGE_MAX_BYTES,
    uploadUrl: 'https://api.cloudinary.com/v1_1/nube/image/upload',
  }
  const file = new File(['x'], 'pan.png', { type: 'image/png' })

  it('sube con la firma y devuelve la URL segura', async () => {
    const fetchImpl = vi.fn<typeof fetch>(async () => Response.json({ secure_url: 'https://res.cloudinary.com/nube/x.png' }))
    await expect(uploadImage(file, signature, fetchImpl)).resolves.toBe('https://res.cloudinary.com/nube/x.png')
    const [url, init] = fetchImpl.mock.calls[0] ?? []
    expect(url).toBe(signature.uploadUrl)
    const body = init?.body as FormData
    expect(Object.fromEntries([...body.entries()].filter(([key]) => key !== 'file'))).toEqual({
      api_key: '123',
      timestamp: '1700000000',
      signature: 'abc',
      folder: 'digitalizatupyme/tienda',
      allowed_formats: 'jpg,png,webp',
    })
  })

  it('un rechazo o una caída se informa con un mensaje legible', async () => {
    await expect(uploadImage(file, signature, async () => new Response(null, { status: 400 }))).rejects.toThrow(
      'Cloudinary no aceptó la foto',
    )
    await expect(
      uploadImage(file, signature, async () => {
        throw new TypeError('offline')
      }),
    ).rejects.toBeInstanceOf(ImageUploadError)
  })
})
