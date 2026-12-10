import { createServer, type RequestListener } from 'node:http'
import { fileURLToPath } from 'node:url'
import { createApp } from './app'
import { loadEnv } from './config/env'
import { createPrismaClient } from './db/client'
import { startAuctionScheduler } from './jobs/auction-scheduler'
import { startDemoJobs } from './jobs/demo-jobs'
import { createSocketBus } from './realtime/bus'
import { activeSandboxIds, attachSocketServer } from './realtime/socket'

const env = loadEnv()
const prisma = createPrismaClient(env.DATABASE_URL)

// The Express app is registered before Socket.IO attaches, so Socket.IO can claim /socket.io
// requests first and pass everything else through (the app needs the socket bus, hence the
// late binding).
let app: RequestListener | undefined
const httpServer = createServer((req, res) => app?.(req, res))
const io = attachSocketServer(httpServer, prisma)
const bus = createSocketBus(io)
app = createApp({
  prisma,
  bus,
  trustProxy: env.TRUST_PROXY,
  httpsOnly: env.HTTPS_ONLY,
  clientDir:
    env.NODE_ENV === 'production'
      ? (env.CLIENT_DIST_DIR ?? fileURLToPath(new URL('../../client/dist', import.meta.url)))
      : undefined,
  demo: {
    ipHashSalt: env.IP_HASH_SALT,
    maxActiveSandboxes: env.MAX_ACTIVE_SANDBOXES,
    sandboxesPerIpPerHour: env.SANDBOXES_PER_IP_PER_HOUR,
    secureCookies: env.NODE_ENV === 'production',
  },
})

const stopScheduler = startAuctionScheduler(prisma, bus)
const stopDemoJobs = startDemoJobs(prisma, bus, () => activeSandboxIds(io))

httpServer.listen(env.PORT, () => {
  console.warn(`[server] listening on http://localhost:${env.PORT} (${env.NODE_ENV})`)
})

function shutdown(signal: string) {
  console.warn(`[server] ${signal} received, shutting down`)
  stopScheduler()
  stopDemoJobs()
  io.close()
  httpServer.close(() => {
    prisma.$disconnect().finally(() => process.exit(0))
  })
}
process.on('SIGTERM', () => shutdown('SIGTERM'))
process.on('SIGINT', () => shutdown('SIGINT'))
