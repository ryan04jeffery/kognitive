import { PrismaMariaDb } from '@prisma/adapter-mariadb'
import { PrismaClient } from '../generated/prisma/client'

/**
 * Builds the base (unscoped) Prisma client.
 *
 * Only infrastructure code may hold this client: the sandbox lifecycle service, scheduled jobs and
 * the scoped-client factory. Feature code receives a `ScopedDb` instead (see ./scoped.ts); the lint
 * config forbids importing this module elsewhere.
 */
export function createPrismaClient(databaseUrl: string, { connectionLimit = 10 } = {}) {
  const url = new URL(databaseUrl)
  const adapter = new PrismaMariaDb({
    host: url.hostname,
    port: Number(url.port || 3306),
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: url.pathname.replace(/^\//, ''),
    connectionLimit,
    // MySQL 8 uses caching_sha2_password; without TLS the driver must fetch the server's key.
    allowPublicKeyRetrieval: true,
  })
  return new PrismaClient({ adapter })
}

export type BasePrismaClient = ReturnType<typeof createPrismaClient>
