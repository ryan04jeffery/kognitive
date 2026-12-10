import { config } from 'dotenv'
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'prisma/config'

// One .env at the repo root serves every workspace. Real env vars (CI, Railway) take precedence.
config({ path: fileURLToPath(new URL('../.env', import.meta.url)), quiet: true })

export default defineConfig({
  schema: 'prisma/schema.prisma',
  migrations: { path: 'prisma/migrations' },
  // Optional so `prisma generate` (run on every install) works without a database configured;
  // migrate commands fail with a clear message if it is missing.
  ...(process.env.DATABASE_URL ? { datasource: { url: process.env.DATABASE_URL } } : {}),
})
