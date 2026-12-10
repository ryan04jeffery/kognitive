import { createId } from '@paralleldrive/cuid2'
import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox, type ScopedDb } from '../db/scoped'
import { createSandbox, deleteSandbox } from '../sandbox/sandbox.service'

const MINUTE = 60_000

/**
 * A blank sandbox with hand-built users and auctions, for tests that need exact balances and times
 * rather than the randomised demo seed.
 */
export async function createScenario(prisma: BasePrismaClient) {
  const sandbox = await createSandbox(prisma, { kind: 'BLANK' })
  const db = scopeToSandbox(prisma, sandbox.id)
  const admin = await db.user.findFirstOrThrow({ where: { role: 'ADMIN' } })
  // Bidders and auctions join this team unless a test says otherwise, so they can bid by default.
  const homeTeam = await db.team.create({
    data: { sandboxId: sandbox.id, name: 'Home team', color: 'sky' },
  })

  return {
    sandboxId: sandbox.id,
    db,
    admin,
    homeTeam,
    /**
     * A bidder with `balance` KogBucks granted (and recorded in the ledger). Joins the home team
     * unless `teamId` is given (`null` for no team).
     */
    async bidder(
      balance: number,
      name = `Bidder ${createId().slice(0, 6)}`,
      teamId: string | null = homeTeam.id,
    ) {
      return createBidder(db, balance, name, teamId)
    },
    async team(name = `Team ${createId().slice(0, 6)}`) {
      return db.team.create({ data: { sandboxId: db.$sandboxId, name, color: 'violet' } })
    },
    async liveAuction(options: { startingBid?: number; endsInMs?: number; teamId?: string } = {}) {
      const now = Date.now()
      return createAuction(db, {
        teamId: options.teamId ?? homeTeam.id,
        status: 'LIVE',
        startsAt: new Date(now - 10 * MINUTE),
        endsAt: new Date(now + (options.endsInMs ?? 30 * MINUTE)),
        startingBid: options.startingBid ?? 10,
      })
    },
    async upcomingAuction(startsInMs = 30 * MINUTE) {
      const now = Date.now()
      return createAuction(db, {
        teamId: homeTeam.id,
        status: 'UPCOMING',
        startsAt: new Date(now + startsInMs),
        endsAt: new Date(now + startsInMs + 60 * MINUTE),
        startingBid: 10,
      })
    },
    cleanup: () => deleteSandbox(prisma, sandbox.id),
  }
}

export type Scenario = Awaited<ReturnType<typeof createScenario>>

async function createBidder(
  db: ScopedDb,
  balance: number,
  displayName: string,
  teamId: string | null,
) {
  const user = await db.user.create({
    data: {
      sandboxId: db.$sandboxId,
      email: `${createId()}@test.local`,
      displayName,
      role: 'USER',
      teamId,
      availableBalance: balance,
      avatarColor: 'sky',
    },
  })
  await db.ledgerEntry.create({
    data: { sandboxId: db.$sandboxId, userId: user.id, type: 'GRANT', amount: balance },
  })
  return user
}

async function createAuction(
  db: ScopedDb,
  input: {
    teamId: string
    status: 'LIVE' | 'UPCOMING'
    startsAt: Date
    endsAt: Date
    startingBid: number
  },
) {
  return db.auction.create({
    data: {
      sandboxId: db.$sandboxId,
      title: `Test item ${createId().slice(0, 6)}`,
      description: 'Test item',
      category: 'Tech',
      marketValue: 500,
      ...input,
    },
  })
}

/** Checks the money invariants for every user in a sandbox; returns a list of violations. */
export async function balanceViolations(db: ScopedDb) {
  const [users, ledger, leadingBids] = await Promise.all([
    db.user.findMany(),
    db.ledgerEntry.findMany(),
    db.bid.findMany({ where: { status: 'LEADING' } }),
  ])
  const problems: string[] = []
  for (const user of users) {
    const sum = (type: string) =>
      ledger
        .filter((e) => e.userId === user.id && e.type === type)
        .reduce((total, e) => total + e.amount, 0)
    const available = sum('GRANT') + sum('ADJUST') - sum('HOLD') + sum('RELEASE')
    const held = sum('HOLD') - sum('RELEASE') - sum('CAPTURE')
    const leading = leadingBids
      .filter((b) => b.userId === user.id)
      .reduce((t, b) => t + b.amount, 0)

    if (user.availableBalance !== available)
      problems.push(`${user.displayName}: available ${user.availableBalance} ≠ ledger ${available}`)
    if (user.heldBalance !== held)
      problems.push(`${user.displayName}: held ${user.heldBalance} ≠ ledger ${held}`)
    if (user.heldBalance !== leading)
      problems.push(`${user.displayName}: held ${user.heldBalance} ≠ leading bids ${leading}`)
    if (user.availableBalance < 0 || user.heldBalance < 0)
      problems.push(`${user.displayName}: negative balance`)
  }
  return problems
}
