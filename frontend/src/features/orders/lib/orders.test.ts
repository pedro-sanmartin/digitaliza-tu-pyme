import { describe, expect, it } from 'vitest'
import { ordersQuery } from '../api/orders.api'
import {
  dispatchPreview,
  doneMessage,
  draftTotal,
  filterCount,
  formatOrderDateTime,
  formatPhone,
  hasErrors,
  linesSummary,
  needsConfirmation,
  nextAction,
  openOrderFromQuery,
  paramsFromQuery,
  queryFromParams,
  validPhone,
  validateDraft,
  whatsappLink,
  type DraftLine,
  type DraftOrder,
} from './orders'
import { setOrderFlash, takeOrderFlash } from './flash'

/** Reglas puras de la spec 3A-2 (plan de pruebas: unitarias). Los códigos de prueba no usan "#" (check-tokens). */

const ID = '6a895161-efc0-4b3c-8175-e89a4449fe58'
const SUMMARY = { total: 22, nuevo: 3, en_preparacion: 2, despachado: 1, entregado: 15, cancelado: 1, deliveredToday: 4 }

const line = (overrides: Partial<DraftLine> = {}): DraftLine => ({
  productId: 'p-1',
  name: 'Hallulla',
  priceClp: 1200,
  available: 38,
  quantity: '2',
  ...overrides,
})
const draft = (overrides: Partial<DraftOrder> = {}): DraftOrder => ({
  customerName: 'Rosa Pinto',
  customerPhone: '',
  customerEmail: '',
  channel: 'whatsapp',
  lines: [line()],
  ...overrides,
})

describe('parámetros de la URL (alcance 1)', () => {
  it('lee la URL tolerando valores inválidos', () => {
    expect(paramsFromQuery({})).toEqual({ pagina: 1, buscar: '', estado: 'todos' })
    expect(paramsFromQuery({ pagina: '3', buscar: '  Juan ', estado: 'despachado' })).toEqual({
      pagina: 3,
      buscar: 'Juan',
      estado: 'despachado',
    })
    expect(paramsFromQuery({ pagina: '-1', estado: 'perdido' })).toEqual({ pagina: 1, buscar: '', estado: 'todos' })
  })

  it('arma la URL sin los valores por defecto y con el pedido abierto', () => {
    expect(queryFromParams({ pagina: 1, buscar: '', estado: 'todos' })).toEqual({})
    expect(queryFromParams({ pagina: 2, buscar: 'Ana', estado: 'nuevo' }, ID)).toEqual({
      pagina: '2',
      buscar: 'Ana',
      estado: 'nuevo',
      pedido: ID,
    })
  })

  it('solo abre el detalle con un id válido', () => {
    expect(openOrderFromQuery({ pedido: ID })).toBe(ID)
    expect(openOrderFromQuery({ pedido: 'abc' })).toBeNull()
    expect(openOrderFromQuery({})).toBeNull()
  })

  it('la API recibe solo lo que cambia', () => {
    expect(ordersQuery({ pagina: 1, buscar: '', estado: 'todos' })).toBe('')
    expect(ordersQuery({ pagina: 2, buscar: 'Ana', estado: 'cancelado' })).toBe('?pagina=2&buscar=Ana&estado=cancelado')
  })

  it('cuenta cada filtro con el resumen de la tienda', () => {
    expect(filterCount('todos', SUMMARY)).toBe(22)
    expect(filterCount('nuevo', SUMMARY)).toBe(3)
  })
})

describe('lista y acciones (alcances 2 y 3)', () => {
  it('resume los productos de un pedido', () => {
    expect(linesSummary([{ name: 'Hallulla', quantity: 10 }, { name: 'Empanada de pino', quantity: 5 }])).toBe(
      '10 Hallulla + 5 Empanada de pino',
    )
    expect(linesSummary([])).toBe('Sin productos')
  })

  it('cada estado tiene su siguiente paso; entregados y cancelados no tienen', () => {
    expect(nextAction('nuevo')).toEqual({ target: 'en_preparacion', label: 'Aceptar' })
    expect(nextAction('en_preparacion')).toEqual({ target: 'despachado', label: 'Marcar despachado' })
    expect(nextAction('despachado')).toEqual({ target: 'entregado', label: 'Marcar entregado' })
    expect(nextAction('entregado')).toBeNull()
    expect(nextAction('cancelado')).toBeNull()
  })

  it('despachar y cancelar piden confirmación (decisión 1)', () => {
    expect(needsConfirmation('despachado')).toBe(true)
    expect(needsConfirmation('cancelado')).toBe(true)
    expect(needsConfirmation('en_preparacion')).toBe(false)
    expect(needsConfirmation('entregado')).toBe(false)
  })

  it('anuncia el resultado y lo que se descontará del stock', () => {
    expect(doneMessage('PED-291', 'despachado')).toBe('Pedido PED-291 despachado')
    expect(doneMessage('PED-292', 'en_preparacion')).toBe('Pedido PED-292 aceptado')
    expect(dispatchPreview([{ name: 'Marraqueta', quantity: 2 }, { name: 'Torta de chocolate', quantity: 1 }])).toBe(
      'Se descontarán de tu stock: 2 Marraqueta, 1 Torta de chocolate.',
    )
  })

  it('formatea la fecha en la hora de Chile', () => {
    expect(formatOrderDateTime('2026-12-18T17:30:00.000Z')).toBe('18 dic 2026, 14:30')
  })
})

describe('contacto (decisión 4)', () => {
  it('el enlace de WhatsApp lleva solo dígitos', () => {
    expect(whatsappLink('+56987654321')).toBe('https://wa.me/56987654321')
    expect(whatsappLink('+56 9 8765-4321')).toBe('https://wa.me/56987654321')
    expect(whatsappLink(null)).toBeNull()
    expect(whatsappLink('123')).toBeNull()
  })

  it('muestra el celular agrupado', () => {
    expect(formatPhone('+56987654321')).toBe('+56 9 8765 4321')
    expect(formatPhone('+5422334455')).toBe('+5422334455')
  })
})

describe('pedido manual (decisión 2)', () => {
  it('acepta celulares chilenos con o sin +56', () => {
    expect(validPhone('9 8765 4321')).toBe(true)
    expect(validPhone('+56 9 8765-4321')).toBe(true)
    expect(validPhone('8765 4321')).toBe(false)
  })

  it('suma el total en vivo sin contar cantidades inválidas', () => {
    expect(draftTotal([line(), line({ productId: 'p-2', priceClp: 1500, quantity: '3' })])).toBe(6900)
    expect(draftTotal([line({ quantity: 'dos' })])).toBe(0)
  })

  it('un pedido completo no tiene errores', () => {
    expect(hasErrors(validateDraft(draft()))).toBe(false)
  })

  it('pide nombre, canal y al menos un producto', () => {
    const errors = validateDraft(draft({ customerName: ' ', channel: '', lines: [] }))
    expect(errors.customerName).toBe('Ingresa el nombre del cliente.')
    expect(errors.channel).toContain('WhatsApp')
    expect(errors.lines).toBe('Agrega al menos un producto.')
  })

  it('revisa celular y correo solo si se escriben', () => {
    const errors = validateDraft(draft({ customerPhone: '1234', customerEmail: 'rosa@' }))
    expect(errors.customerPhone).toContain('9 dígitos')
    expect(errors.customerEmail).toBe('Ingresa un correo válido.')
  })

  it('avisa por línea las cantidades inválidas o sobre el stock', () => {
    const errors = validateDraft(
      draft({
        lines: [
          line({ productId: 'a', quantity: '0' }),
          line({ productId: 'b', quantity: '50' }),
          line({ productId: 'c', available: 1, quantity: '2' }),
        ],
      }),
    )
    expect(errors.byLine).toEqual({
      a: 'Ingresa una cantidad entera de al menos 1.',
      b: 'Solo quedan 38 unidades.',
      c: 'Solo queda 1 unidad.',
    })
    expect(hasErrors(errors)).toBe(true)
  })

  it('el aviso entre pantallas se muestra una sola vez', () => {
    setOrderFlash('Pedido PED-293 creado')
    expect(takeOrderFlash()).toBe('Pedido PED-293 creado')
    expect(takeOrderFlash()).toBeNull()
  })
})
