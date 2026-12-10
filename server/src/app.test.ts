import { healthResponseSchema } from '@kognitive/shared'
import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { createApp } from './app'

describe('app', () => {
  const app = createApp()

  it('GET /api/health returns a payload matching the shared contract', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(healthResponseSchema.safeParse(res.body).success).toBe(true)
  })

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: 'Not found' })
  })
})
