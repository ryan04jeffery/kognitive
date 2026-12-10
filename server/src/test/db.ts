import { createPrismaClient } from '../db/client'

/** Base client for integration tests, pointed at the test database by vitest.config.ts. */
export function createTestPrisma() {
  const url = process.env.DATABASE_URL
  if (!url?.includes('_test')) {
    throw new Error(`Refusing to run integration tests against a non-test database: ${url}`)
  }
  return createPrismaClient(url, { connectionLimit: 5 })
}
