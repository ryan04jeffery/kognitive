import { describe, expect, it } from 'vitest'
import { healthResponseSchema } from './health'

describe('healthResponseSchema', () => {
  it('accepts a valid payload', () => {
    const payload = { status: 'ok', uptimeSeconds: 12.5, timestamp: new Date().toISOString() }
    expect(healthResponseSchema.parse(payload)).toEqual(payload)
  })

  it('rejects a non-ok status', () => {
    const result = healthResponseSchema.safeParse({
      status: 'down',
      uptimeSeconds: 1,
      timestamp: new Date().toISOString(),
    })
    expect(result.success).toBe(false)
  })
})
