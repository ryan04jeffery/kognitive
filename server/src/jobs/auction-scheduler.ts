import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox } from '../db/scoped'
import {
  activateAuction,
  publishSettlement,
  settleAuction,
} from '../modules/auctions/settlement.service'
import type { RealtimeBus } from '../realtime/bus'

const BATCH_SIZE = 200

/**
 * One sweep across every sandbox: opens auctions whose start time has arrived and settles those
 * whose end time has passed. Uses the (status, startsAt) / (status, endsAt) indexes, so an idle
 * sweep is two cheap index range scans.
 */
export async function runSchedulerTick(
  prisma: BasePrismaClient,
  bus: RealtimeBus,
  now = new Date(),
) {
  const due = await prisma.auction.findMany({
    where: {
      OR: [
        { status: 'UPCOMING', startsAt: { lte: now } },
        { status: 'LIVE', endsAt: { lte: now } },
      ],
    },
    select: { id: true, sandboxId: true, status: true },
    orderBy: { endsAt: 'asc' },
    take: BATCH_SIZE,
  })

  let transitions = 0
  for (const auction of due) {
    const db = scopeToSandbox(prisma, auction.sandboxId)
    try {
      if (auction.status === 'UPCOMING') {
        const live = await activateAuction(db, auction.id, now)
        if (live) {
          bus.toSandbox(auction.sandboxId, 'auction:updated', live)
          transitions++
        }
      } else {
        const settlement = await settleAuction(db, auction.id, now)
        if (settlement) {
          publishSettlement(bus, auction.sandboxId, settlement)
          transitions++
        }
      }
    } catch (error) {
      console.error(`[scheduler] failed to transition auction ${auction.id}`, error)
    }
  }
  return transitions
}

/** Runs the scheduler every `intervalMs`, never overlapping ticks. Returns a stop function. */
export function startAuctionScheduler(
  prisma: BasePrismaClient,
  bus: RealtimeBus,
  intervalMs = 1000,
) {
  let running = false
  const timer = setInterval(() => {
    if (running) return
    running = true
    runSchedulerTick(prisma, bus)
      .catch((error: unknown) => console.error('[scheduler] tick failed', error))
      .finally(() => {
        running = false
      })
  }, intervalMs)
  timer.unref()
  return () => clearInterval(timer)
}
