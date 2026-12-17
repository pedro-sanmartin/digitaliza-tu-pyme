import express from 'express'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { correlationId, isValidCorrelationId } from '../../src/shared/middleware/correlation-id.js'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/

function app() {
  const instance = express()
  instance.use(correlationId())
  instance.get('/', (req, res) => {
    res.json({ id: req.correlationId })
  })
  return instance
}

describe('correlationId', () => {
  it('genera un UUID si no viene la cabecera', async () => {
    const res = await request(app()).get('/')
    expect(res.headers['x-correlation-id']).toMatch(UUID)
    expect(res.body.id).toBe(res.headers['x-correlation-id'])
  })

  it('devuelve el ID recibido si es válido', async () => {
    const res = await request(app()).get('/').set('x-correlation-id', 'front-req_0001.a')
    expect(res.headers['x-correlation-id']).toBe('front-req_0001.a')
  })

  it.each(['corto', 'con espacios 123', 'inyeccion\\n{"level":60}', 'x'.repeat(129)])(
    'reemplaza un ID inválido: %s',
    async (value) => {
      const res = await request(app()).get('/').set('x-correlation-id', value)
      expect(res.headers['x-correlation-id']).toMatch(UUID)
    },
  )

  it('valida el formato', () => {
    expect(isValidCorrelationId('6f1c2b8e-4d3a-4f6b-9a7e-1c2d3e4f5a6b')).toBe(true)
    expect(isValidCorrelationId(undefined)).toBe(false)
  })
})
