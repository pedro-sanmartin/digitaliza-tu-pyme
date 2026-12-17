import { describe, expect, it } from 'vitest'
import { buildProblem, HttpError, titleFor } from '../../src/shared/http/problem.js'

describe('problem+json', () => {
  it('arma el cuerpo RFC 7807 con correlationId', () => {
    expect(buildProblem(404, '/x', 'abc12345', { detail: 'No existe' })).toEqual({
      type: 'about:blank',
      title: 'Recurso no encontrado',
      status: 404,
      detail: 'No existe',
      instance: '/x',
      correlationId: 'abc12345',
    })
  })

  it('incluye errors[] solo cuando se entregan', () => {
    expect(buildProblem(500, '/', 'id-123456')).not.toHaveProperty('errors')
    const errors = [{ path: 'email', message: 'Inválido', code: 'invalid_format' }]
    expect(buildProblem(422, '/', 'id-123456', { errors }).errors).toEqual(errors)
  })

  it('usa un título genérico para estados sin título propio', () => {
    expect(titleFor(418)).toBe('Solicitud inválida')
    expect(titleFor(502)).toBe('Error interno')
  })

  it('HttpError conserva estado y detalle', () => {
    const error = new HttpError(409, 'El slug ya existe')
    expect(error).toMatchObject({ status: 409, detail: 'El slug ya existe', message: 'El slug ya existe' })
  })
})
