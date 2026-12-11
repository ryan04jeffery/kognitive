import type { HealthResponse } from '@auction-house/shared'
import { Router } from 'express'
import type { BasePrismaClient } from '../db/client'

const DB_TIMEOUT_MS = 2_000

/** Resolves true if the database answers `SELECT 1` in time. */
async function databaseReachable(prisma: BasePrismaClient): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined
  const timeout = new Promise<false>((resolve) => {
    timer = setTimeout(() => resolve(false), DB_TIMEOUT_MS)
  })
  try {
    const ping = prisma.$queryRaw`SELECT 1`.then(
      () => true,
      () => false,
    )
    return await Promise.race([ping, timeout])
  } finally {
    clearTimeout(timer)
  }
}

/** Health check for the platform: 200 when the app and its database work, 503 otherwise. */
export function createHealthRouter(prisma: BasePrismaClient) {
  const router = Router()
  router.get('/', async (_req, res) => {
    const dbOk = await databaseReachable(prisma)
    const body: HealthResponse = {
      status: dbOk ? 'ok' : 'error',
      database: dbOk ? 'ok' : 'unreachable',
      uptimeSeconds: process.uptime(),
      timestamp: new Date().toISOString(),
    }
    res
      .status(dbOk ? 200 : 503)
      .setHeader('Cache-Control', 'no-store')
      .json(body)
  })
  return router
}
