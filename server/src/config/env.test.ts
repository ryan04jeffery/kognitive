import { describe, expect, it } from 'vitest'
import { loadEnv } from './env'

describe('loadEnv', () => {
  const DATABASE_URL = 'mysql://user:pass@localhost:3306/kognitive'

  it('applies defaults', () => {
    expect(loadEnv({ DATABASE_URL })).toEqual({ NODE_ENV: 'development', PORT: 4000, DATABASE_URL })
  })

  it('coerces PORT from a string', () => {
    expect(loadEnv({ DATABASE_URL, PORT: '8080' }).PORT).toBe(8080)
  })

  it('throws on invalid values', () => {
    expect(() => loadEnv({ DATABASE_URL, PORT: 'abc' })).toThrow(/Invalid environment/)
  })

  it('requires a MySQL DATABASE_URL', () => {
    expect(() => loadEnv({})).toThrow(/DATABASE_URL/)
    expect(() => loadEnv({ DATABASE_URL: 'postgres://x@y/z' })).toThrow(/DATABASE_URL/)
  })
})
