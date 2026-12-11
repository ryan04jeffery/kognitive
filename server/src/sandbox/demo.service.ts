import { createHash } from 'node:crypto'
import {
  SANDBOX_IDLE_TTL_MS,
  type FastForwardInput,
  type FastForwardResult,
  type SandboxInfo,
} from '@auction-house/shared'
import type { BasePrismaClient } from '../db/client'
import type { Sandbox } from '../generated/prisma/client'
import { AppError } from '../http/errors'
import { createSandbox, deleteSandbox } from './sandbox.service'
import type { DemoConfig } from './demo-config'

/**
 * Demo-layer operations on whole sandboxes. Infrastructure code like sandbox.service: it uses the
 * base client, and every query names its sandbox explicitly.
 */

const HOUR = 3_600_000
const MINUTE = 60_000

export const hashIp = (ip: string, salt: string) =>
  createHash('sha256').update(`${salt}:${ip}`).digest('hex')

export const toSandboxInfo = (s: Sandbox): SandboxInfo => ({
  sandboxId: s.id,
  kind: s.kind,
  botsEnabled: s.botsEnabled,
  createdAt: s.createdAt.toISOString(),
  expiresAt: new Date(s.lastActiveAt.getTime() + SANDBOX_IDLE_TTL_MS).toISOString(),
})

/**
 * Creates a sandbox for a visitor, enforcing the per-IP hourly limit and the global cap. Counts come
 * from the database, so they survive restarts. (A determined attacker with many IPs could still
 * fill the cap; the cap is what bounds the damage, and idle sandboxes expire after a day.)
 */
export async function createVisitorSandbox(
  prisma: BasePrismaClient,
  config: DemoConfig,
  input: { kind: 'DEMO' | 'BLANK'; ip: string },
  now = new Date(),
) {
  const creatorIpHash = hashIp(input.ip, config.ipHashSalt)
  const [recentFromIp, active] = await Promise.all([
    prisma.sandbox.count({
      where: { creatorIpHash, createdAt: { gte: new Date(now.getTime() - HOUR) } },
    }),
    prisma.sandbox.count(),
  ])
  if (recentFromIp >= config.sandboxesPerIpPerHour) {
    throw new AppError(
      429,
      'RATE_LIMITED',
      'You have made a lot of sandboxes recently. Reuse one, or try again in an hour.',
    )
  }
  if (active >= config.maxActiveSandboxes) {
    throw new AppError(503, 'DEMO_BUSY', 'The demo is very busy right now. Please try again soon.')
  }
  return createSandbox(prisma, { kind: input.kind, creatorIpHash, now })
}

/** Replaces a sandbox with a freshly seeded one of the same kind. Returns the new sandbox. */
export async function resetSandbox(prisma: BasePrismaClient, sandbox: Sandbox, now = new Date()) {
  const fresh = await createSandbox(prisma, {
    kind: sandbox.kind,
    creatorIpHash: sandbox.creatorIpHash,
    now,
  })
  await deleteSandbox(prisma, sandbox.id)
  return fresh
}

/**
 * Makes time pass: every auction that hasn't finished has its start and end moved earlier, and the
 * scheduler then opens and settles them as if the time had really gone by. Bumping `version` makes
 * any bid racing this shift retry against the new end time.
 */
export async function fastForward(
  prisma: BasePrismaClient,
  sandboxId: string,
  input: FastForwardInput,
  now = new Date(),
): Promise<FastForwardResult> {
  let minutes: number
  if ('minutes' in input) {
    minutes = input.minutes
  } else {
    const next = await prisma.auction.findFirst({
      where: { sandboxId, status: 'LIVE' },
      orderBy: { endsAt: 'asc' },
      select: { endsAt: true },
    })
    const upcoming = next
      ? null
      : await prisma.auction.findFirst({
          where: { sandboxId, status: 'UPCOMING' },
          orderBy: { startsAt: 'asc' },
          select: { startsAt: true },
        })
    const target = next?.endsAt ?? upcoming?.startsAt
    if (!target)
      throw new AppError(409, 'NOTHING_TO_SKIP', 'There are no live or upcoming auctions')
    minutes = Math.max(1, Math.ceil((target.getTime() - now.getTime()) / MINUTE))
  }

  const shifted = await prisma.$executeRaw`
    UPDATE Auction
       SET startsAt = startsAt - INTERVAL ${minutes} MINUTE,
           endsAt = endsAt - INTERVAL ${minutes} MINUTE,
           version = version + 1
     WHERE sandboxId = ${sandboxId} AND status IN ('UPCOMING', 'LIVE')`
  return { minutes, shifted }
}

export async function setBotsEnabled(
  prisma: BasePrismaClient,
  sandboxId: string,
  enabled: boolean,
) {
  return prisma.sandbox.update({ where: { id: sandboxId }, data: { botsEnabled: enabled } })
}
