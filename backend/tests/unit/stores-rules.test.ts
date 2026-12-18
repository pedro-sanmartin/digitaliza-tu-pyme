import { describe, expect, it } from 'vitest'
import { assertReachable, nextStatus, pendingStep } from '../../src/modules/stores/onboarding.js'
import { baseSlug, slugCandidate, slugify, slugProblem } from '../../src/modules/stores/slug.js'
import { normalizeWhatsapp } from '../../src/modules/stores/stores.schemas.js'
import { HttpError } from '../../src/shared/http/problem.js'

describe('slug (D-06, RB-06)', () => {
  it('minúsculas, sin tildes, ñ → n y guiones', () => {
    expect(slugify('Panadería Doña Rosa')).toBe('panaderia-dona-rosa')
    expect(slugify('  ¡Café & Té!  Ñuñoa ')).toBe('cafe-te-nunoa')
    expect(slugify('Ropa_Infantil   2026')).toBe('ropa-infantil-2026')
  })

  it('el base siempre tiene entre 3 y 60 caracteres y no termina en guion', () => {
    expect(baseSlug('Yo')).toBe('yo-tienda')
    expect(baseSlug('¡!')).toBe('mi-tienda')
    const long = baseSlug(`${'Almacén '.repeat(10)}y botillería`)
    expect(long.length).toBeLessThanOrEqual(60)
    expect(long.endsWith('-')).toBe(false)
  })

  it('los sufijos respetan el largo máximo', () => {
    expect(slugCandidate('panaderia', 1)).toBe('panaderia')
    expect(slugCandidate('panaderia', 2)).toBe('panaderia-2')
    const base = 'a'.repeat(60)
    expect(slugCandidate(base, 12)).toBe(`${'a'.repeat(57)}-12`)
  })

  it('valida slugs escritos a mano: formato y palabras reservadas', () => {
    expect(slugProblem('panaderia-dona-rosa')).toBeNull()
    expect(slugProblem('ab')).toBe('format')
    expect(slugProblem('-panaderia')).toBe('format')
    expect(slugProblem('Panaderia')).toBe('format')
    expect(slugProblem('pan--amasado')).toBe('format')
    expect(slugProblem('admin')).toBe('reserved')
    expect(slugProblem('login')).toBe('reserved')
  })
})

describe('WhatsApp (mockup P2)', () => {
  it.each([
    ['9 1234 5678', '+56912345678'],
    ['+56 9 1234 5678', '+56912345678'],
    ['56912345678', '+56912345678'],
    ['9-1234-5678', '+56912345678'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeWhatsapp(input)).toBe(expected)
  })

  it.each(['2 2345 6789', '91234567', '9123456789', '+54 9 1234 5678', 'nueve'])('rechaza %s', (input) => {
    expect(normalizeWhatsapp(input)).toBeNull()
  })
})

describe('onboarding (RB-05)', () => {
  it('el estado guarda el paso pendiente', () => {
    expect(pendingStep('paso_1')).toBe(1)
    expect(pendingStep('paso_4')).toBe(4)
    expect(pendingStep('completo')).toBe(5)
  })

  it('completar el paso pendiente avanza; guardar sin completar no', () => {
    expect(nextStatus('paso_2', 2, true)).toBe('paso_3')
    expect(nextStatus('paso_2', 2, false)).toBe('paso_2')
    expect(nextStatus('paso_4', 4, true)).toBe('completo')
  })

  it('volver a un paso anterior nunca retrocede el estado', () => {
    expect(nextStatus('paso_4', 1, true)).toBe('paso_4')
    expect(nextStatus('completo', 2, true)).toBe('completo')
    expect(nextStatus('completo', 3, false)).toBe('completo')
  })

  it('no se puede saltar pasos (409)', () => {
    expect(() => assertReachable('paso_2', 2)).not.toThrow()
    expect(() => assertReachable('paso_2', 1)).not.toThrow()
    expect(() => assertReachable('paso_2', 3)).toThrow(HttpError)
    expect(() => assertReachable('paso_2', 4)).toThrow('Completa primero el paso 2.')
    expect(() => assertReachable('completo', 4)).not.toThrow()
  })
})
