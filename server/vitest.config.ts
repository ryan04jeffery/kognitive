import { config } from 'dotenv'
import { fileURLToPath } from 'node:url'
import { defineProject } from 'vitest/config'

config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })

// Integration tests always run against the dedicated test database, never the dev database.
const testDatabaseUrl = process.env.TEST_DATABASE_URL
if (!testDatabaseUrl) {
  throw new Error('TEST_DATABASE_URL is not set. Copy .env.example to .env (see README).')
}

export default defineProject({
  test: {
    name: 'server',
    environment: 'node',
    env: { DATABASE_URL: testDatabaseUrl, NODE_ENV: 'test' },
    globalSetup: ['./src/test/global-setup.ts'],
    // Integration tests share one database; each file owns its own sandboxes, so files can run in
    // parallel, but keep tests inside a file sequential.
    sequence: { concurrent: false },
    testTimeout: 20_000,
    hookTimeout: 60_000,
  },
})
