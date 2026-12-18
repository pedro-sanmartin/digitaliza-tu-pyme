import { afterEach, describe, expect, it, vi } from 'vitest'
import { setAnalyticsSink, track } from './analytics'

describe('analytics (spec 1B-2, decisión 5)', () => {
  afterEach(() => {
    setAnalyticsSink(null)
  })

  it('sin destino registrado (antes del banner de cookies de 5B-1) no envía nada ni falla', () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch')
    expect(() => track('onboarding_step', { step: 1 })).not.toThrow()
    expect(fetchSpy).not.toHaveBeenCalled()
    fetchSpy.mockRestore()
  })

  it('con un destino registrado le entrega el evento y sus parámetros', () => {
    const sink = vi.fn()
    setAnalyticsSink(sink)
    track('onboarding_step', { step: 3 })
    track('onboarding_complete', {})
    expect(sink.mock.calls).toEqual([
      ['onboarding_step', { step: 3 }],
      ['onboarding_complete', {}],
    ])
  })
})
