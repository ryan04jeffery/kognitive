import { createServer } from 'node:http'
import { createApp } from './app'
import { loadEnv } from './config/env'
import { createPrismaClient } from './db/client'
import { startAuctionScheduler } from './jobs/auction-scheduler'
import { startDemoJobs } from './jobs/demo-jobs'
import { createSocketBus } from './realtime/bus'
import { activeSandboxIds, attachSocketServer } from './realtime/socket'

const env = loadEnv()
const prisma = createPrismaClient(env.DATABASE_URL)

const httpServer = createServer()
const io = attachSocketServer(httpServer, prisma)
const bus = createSocketBus(io)
httpServer.on(
  'request',
  createApp({
    prisma,
    bus,
    trustProxy: env.TRUST_PROXY,
    demo: {
      ipHashSalt: env.IP_HASH_SALT,
      maxActiveSandboxes: env.MAX_ACTIVE_SANDBOXES,
      sandboxesPerIpPerHour: env.SANDBOXES_PER_IP_PER_HOUR,
      secureCookies: env.NODE_ENV === 'production',
    },
  }),
)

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
