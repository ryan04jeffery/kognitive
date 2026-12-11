import { healthResponseSchema } from '@auction-house/shared'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import request from 'supertest'
import { afterAll, describe, expect, it } from 'vitest'
import { createApp } from './app'
import { createPrismaClient } from './db/client'
import { createRecordingBus } from './realtime/bus'
import { createTestPrisma } from './test/db'

describe('app', () => {
  const prisma = createTestPrisma()
  const app = createApp({ prisma, bus: createRecordingBus().bus })
  afterAll(() => prisma.$disconnect())

  it('GET /api/health reports a reachable database, matching the shared contract', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(healthResponseSchema.parse(res.body)).toMatchObject({ status: 'ok', database: 'ok' })
  })

  it('GET /api/health returns 503 when the database is unreachable', async () => {
    // Nothing listens on port 1, so the connection is refused straight away.
    const deadDb = createPrismaClient('mysql://nobody:nothing@127.0.0.1:1/none', {
      connectionLimit: 1,
    })
    try {
      const res = await request(createApp({ prisma: deadDb, bus: createRecordingBus().bus })).get(
        '/api/health',
      )
      expect(res.status).toBe(503)
      expect(healthResponseSchema.parse(res.body)).toMatchObject({
        status: 'error',
        database: 'unreachable',
      })
    } finally {
      await deadDb.$disconnect()
    }
  })

  it('returns JSON 404 for unknown API routes', async () => {
    const res = await request(app).get('/api/does-not-exist')
    expect(res.status).toBe(404)
    expect(res.body).toEqual({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })

  it('sends a strict same-origin content security policy', async () => {
    const res = await request(app).get('/api/health')
    const csp = res.headers['content-security-policy']
    expect(csp).toContain("default-src 'self'")
    expect(csp).toContain("script-src 'self';")
    expect(csp).toContain("frame-ancestors 'none'")
    expect(csp).not.toContain('upgrade-insecure-requests')
    expect(res.headers['strict-transport-security']).toBeUndefined()
  })

  it('adds HSTS and upgrade-insecure-requests when HTTPS-only', async () => {
    const httpsApp = createApp({ prisma, bus: createRecordingBus().bus, httpsOnly: true })
    const res = await request(httpsApp).get('/api/health')
    expect(res.headers['content-security-policy']).toContain('upgrade-insecure-requests')
    expect(res.headers['strict-transport-security']).toMatch(/max-age=\d+/)
  })

  describe('serving the built client', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'kog-client-'))
    mkdirSync(path.join(dir, 'assets'))
    writeFileSync(path.join(dir, 'index.html'), '<!doctype html><title>Auction House</title>')
    writeFileSync(path.join(dir, 'assets', 'index-abc123.js'), 'console.log(1)')
    writeFileSync(path.join(dir, 'theme-init.js'), '// theme')
    const site = createApp({ prisma, bus: createRecordingBus().bus, clientDir: dir })
    afterAll(() => rmSync(dir, { recursive: true, force: true }))

    it('caches hashed assets for a year and revalidates unhashed files', async () => {
      const asset = await request(site).get('/assets/index-abc123.js')
      expect(asset.status).toBe(200)
      expect(asset.headers['cache-control']).toBe('public, max-age=31536000, immutable')

      const theme = await request(site).get('/theme-init.js')
      expect(theme.status).toBe(200)
      expect(theme.headers['cache-control']).toBe('public, max-age=0, must-revalidate')
    })

    it('answers client-side routes with index.html, uncached', async () => {
      for (const route of ['/', '/s/abc123/auctions', '/s/abc123/admin/users']) {
        const res = await request(site).get(route).set('Accept', 'text/html')
        expect(res.status).toBe(200)
        expect(res.text).toContain('<title>Auction House</title>')
        expect(res.headers['cache-control']).toBe('no-cache')
      }
    })

    it('keeps API 404s as JSON and does not answer non-HTML requests with the page', async () => {
      const api = await request(site).get('/api/nope').set('Accept', 'text/html')
      expect(api.status).toBe(404)
      expect(api.body.error.code).toBe('NOT_FOUND')

      const missingAsset = await request(site).get('/assets/missing.js').set('Accept', '*/*')
      expect(missingAsset.status).toBe(404)
      expect(missingAsset.text).not.toContain('<title>Auction House</title>')

      const post = await request(site).post('/s/abc/auctions').set('Accept', 'text/html')
      expect(post.status).toBe(404)
    })

    it('refuses to start without a client build', () => {
      expect(() =>
        createApp({ prisma, bus: createRecordingBus().bus, clientDir: path.join(dir, 'missing') }),
      ).toThrow(/Client build not found/)
    })
  })
})
