import express, { Router } from 'express'
import helmet from 'helmet'
import type { BasePrismaClient } from './db/client'
import { errorHandler } from './http/errors'
import { staticClient } from './http/static-client'
import { requireUser } from './modules/auth/auth.middleware'
import { authRouter } from './modules/auth/auth.routes'
import { createAdminRouter } from './modules/admin/admin.routes'
import { createAnnouncementsRouter } from './modules/announcements/announcements.routes'
import { createAuctionsRouter } from './modules/auctions/auctions.routes'
import { createChatRouter } from './modules/chat/chat.routes'
import { createWinsRouter } from './modules/wins/wins.routes'
import type { RealtimeBus } from './realtime/bus'
import { createHealthRouter } from './routes/health'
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
  /** Directory of the built client to serve (production). Omitted in development and tests. */
  clientDir?: string
  /** Served over HTTPS only (production): adds upgrade-insecure-requests to the CSP. */
  httpsOnly?: boolean
}

/** Builds the Express app without binding a port, so tests can drive it with supertest. */
export function createApp({
  prisma,
  bus,
  demo,
  trustProxy = 0,
  clientDir,
  httpsOnly = false,
}: AppDeps) {
  const demoConfig: DemoConfig = { ...defaultDemoConfig, ...demo }
  const app = express()
  app.disable('x-powered-by')
  app.set('trust proxy', trustProxy)
  app.use(
    helmet({
      // Everything is same-origin: scripts and fonts are bundled, the theme script is a file (no
      // inline script), and the socket connects back to this host. Inline styles stay allowed
      // because Radix and Recharts position elements with style attributes.
      contentSecurityPolicy: {
        useDefaults: false,
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'"],
          scriptSrcAttr: ["'none'"],
          styleSrc: ["'self'", "'unsafe-inline'"],
          imgSrc: ["'self'", 'data:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          ...(httpsOnly ? { upgradeInsecureRequests: [] } : {}),
        },
      },
      strictTransportSecurity: httpsOnly,
    }),
  )
  app.use(express.json({ limit: '100kb' }))
  // Lets clients correct countdowns for clock skew.
  app.use('/api', (_req, res, next) => {
    res.setHeader('X-Server-Time', new Date().toISOString())
    next()
  })

  app.use('/api/health', createHealthRouter(prisma))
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
  if (clientDir) app.use(staticClient(clientDir))
  app.use(errorHandler)

  return app
}
