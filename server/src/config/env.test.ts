import { describe, expect, it } from 'vitest'
import { loadEnv } from './env'

describe('loadEnv', () => {
  const DATABASE_URL = 'mysql://user:pass@localhost:3306/auction_house'

  it('applies defaults', () => {
    expect(loadEnv({ DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      PORT: 4000,
      DATABASE_URL,
      TRUST_PROXY: 0,
      IP_HASH_SALT: 'auction-house-dev-salt',
      MAX_ACTIVE_SANDBOXES: 500,
      SANDBOXES_PER_IP_PER_HOUR: 10,
      HTTPS_ONLY: false,
    })
  })

  it('assumes HTTPS in production unless told otherwise', () => {
    const prod = { DATABASE_URL, NODE_ENV: 'production', IP_HASH_SALT: 'a-long-random-salt' }
    expect(loadEnv(prod).HTTPS_ONLY).toBe(true)
    expect(loadEnv({ ...prod, HTTPS_ONLY: '0' }).HTTPS_ONLY).toBe(false)
    expect(() => loadEnv({ ...prod, HTTPS_ONLY: 'yes' })).toThrow(/HTTPS_ONLY/)
  })

  it('refuses to run in production with the development IP salt', () => {
    expect(() => loadEnv({ DATABASE_URL, NODE_ENV: 'production' })).toThrow(/IP_HASH_SALT/)
    const salt = 'a-long-random-production-salt'
    expect(loadEnv({ DATABASE_URL, NODE_ENV: 'production', IP_HASH_SALT: salt }).IP_HASH_SALT).toBe(
      salt,
    )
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
