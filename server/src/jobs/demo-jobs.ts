import { SANDBOX_IDLE_TTL_MS } from '@auction-house/shared'
import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox } from '../db/scoped'
import { runBotsForSandbox } from '../modules/bots/bot-runner'
import type { RealtimeBus } from '../realtime/bus'

const EXPIRY_BATCH = 50

/**
 * Housekeeping for the public demo:
 *  - sandboxes someone has open (a connected socket) count as active, even if they are only
 *    watching, so their idle clock is reset;
 *  - sandboxes idle for 24 hours are deleted, with everything in them (ON DELETE CASCADE).
 */
export async function runExpirySweep(
  prisma: BasePrismaClient,
  activeSandboxIds: string[],
  now = new Date(),
) {
  if (activeSandboxIds.length > 0) {
    await prisma.sandbox.updateMany({
      where: { id: { in: activeSandboxIds } },
      data: { lastActiveAt: now },
    })
  }
  const cutoff = new Date(now.getTime() - SANDBOX_IDLE_TTL_MS)
  let deleted = 0
  for (;;) {
    const expired = await prisma.sandbox.findMany({
      where: { lastActiveAt: { lt: cutoff } },
      select: { id: true },
      take: EXPIRY_BATCH,
    })
    if (expired.length === 0) break
    const result = await prisma.sandbox.deleteMany({
      where: { id: { in: expired.map((s) => s.id) }, lastActiveAt: { lt: cutoff } },
    })
    deleted += result.count
    if (expired.length < EXPIRY_BATCH) break
  }
  return deleted
}

/** Runs bots in every sandbox that someone currently has open and hasn't paused bots in. */
export async function runBotTick(
  prisma: BasePrismaClient,
  bus: RealtimeBus,
  activeSandboxIds: string[],
  options: Parameters<typeof runBotsForSandbox>[2] = {},
) {
  if (activeSandboxIds.length === 0) return
  const sandboxes = await prisma.sandbox.findMany({
    where: { id: { in: activeSandboxIds }, botsEnabled: true },
    select: { id: true },
  })
  for (const { id } of sandboxes) {
    try {
      await runBotsForSandbox(scopeToSandbox(prisma, id), bus, options)
    } catch (error) {
      console.error(`[bots] sandbox ${id} failed`, error)
    }
  }
}

/** Interval runner that never overlaps itself. Returns a stop function. */
function every(intervalMs: number, label: string, task: () => Promise<unknown>) {
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    task()
      .catch((error: unknown) => console.error(`[${label}] failed`, error))
      .finally(() => {
        running = false
      })
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}

export function startDemoJobs(
  prisma: BasePrismaClient,
  bus: RealtimeBus,
  activeSandboxIds: () => string[],
) {
  const stopBots = every(4_000, 'bots', () => runBotTick(prisma, bus, activeSandboxIds()))
  const stopExpiry = every(60_000, 'expiry', async () => {
    const deleted = await runExpirySweep(prisma, activeSandboxIds())
    if (deleted > 0) console.warn(`[expiry] deleted ${deleted} idle sandboxes`)
  })
  return () => {
    stopBots()
    stopExpiry()
  }
}
