import express, { Router } from 'express'
import helmet from 'helmet'
import type { BasePrismaClient } from './db/client'
import { errorHandler } from './http/errors'
import { requireUser } from './modules/auth/auth.middleware'
import { authRouter } from './modules/auth/auth.routes'
import { createAdminRouter } from './modules/admin/admin.routes'
import { createAnnouncementsRouter } from './modules/announcements/announcements.routes'
import { createAuctionsRouter } from './modules/auctions/auctions.routes'
import { createChatRouter } from './modules/chat/chat.routes'
import { createWinsRouter } from './modules/wins/wins.routes'
import type { RealtimeBus } from './realtime/bus'
import { healthRouter } from './routes/health'
import { defaultDemoConfig, type DemoConfig } from './sandbox/demo-config'
import { createDemoRouter } from './sandbox/demo.routes'
import { sandboxContext } from './sandbox/sandbox.middleware'
import { createSandboxRouter } from './sandbox/sandbox.routes'

export interface AppDeps {
  prisma: BasePrismaClient
  bus: RealtimeBus
  demo?: Partial<DemoConfig>
  /** Number of reverse-proxy hops to trust for the client IP. */
  trustProxy?: number
}

/** Builds the Express app without binding a port, so tests can drive it with supertest. */
export function createApp({ prisma, bus, demo, trustProxy = 0 }: AppDeps) {
  const demoConfig: DemoConfig = { ...defaultDemoConfig, ...demo }
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy)
  app.use(helmet())
  app.use(express.json({ limit: '100kb' }))
  // Lets clients correct countdowns for clock skew.
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Server-Time', new Date().toISOString())
    next()
  })

  app.use('/api/health', healthRouter)
  app.use('/api/sandboxes', createSandboxRouter(prisma, demoConfig))

  // Everything sandbox-specific lives under /api/s/:sandboxId and only sees that sandbox.
  const sandboxApi = Router({ mergeParams: true })
  sandboxApi.use(sandboxContext(prisma))
  sandboxApi.use('/', authRouter)
  sandboxApi.use('/auctions', requireUser, createAuctionsRouter(bus))
  sandboxApi.use('/chat', requireUser, createChatRouter(bus))
  sandboxApi.use('/announcements', requireUser, createAnnouncementsRouter(bus))
  sandboxApi.use('/me/wins', requireUser, createWinsRouter())
  sandboxApi.use('/admin', requireUser, createAdminRouter(bus))
  sandboxApi.use('/demo', requireUser, createDemoRouter(prisma, bus, demoConfig))
  app.use('/api/s/:sandboxId', sandboxApi)

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Not found' } })
  })
  app.use(errorHandler)

  return app
}
