import { describe, expect, it } from 'vitest'
import { healthResponseSchema } from './health'

describe('healthResponseSchema', () => {
  const base = { uptimeSeconds: 12.5, timestamp: new Date().toISOString() }

  it('accepts healthy and unhealthy payloads', () => {
    for (const payload of [
      { ...base, status: 'ok', database: 'ok' },
      { ...base, status: 'error', database: 'unreachable' },
    ]) {
      expect(healthResponseSchema.parse(payload)).toEqual(payload)
    }
  })

  it('rejects an unknown status', () => {
    expect(
      healthResponseSchema.safeParse({ ...base, status: 'down', database: 'ok' }).success,
    ).toBe(false)
  })
})
