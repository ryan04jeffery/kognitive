import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createRecordingBus } from '../../realtime/bus'
import { createTestPrisma } from '../../test/db'
import { balanceViolations, createScenario, type Scenario } from '../../test/fixtures'
import { BidError, placeBid, publishBid } from './bidding.service'

// A larger pool than the default so the concurrency tests can run many transactions at once.
const prisma = createTestPrisma(20)
let s: Scenario

beforeEach(async () => {
  s = await createScenario(prisma)
})
afterEach(async () => {
  expect(await balanceViolations(s.db)).toEqual([])
  await s.cleanup()
})
afterAll(() => prisma.$disconnect())

const bid = (userId: string, auctionId: string, expectedAmount: number) =>
  placeBid(s.db, { auctionId, userId, expectedAmount })

const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  if (!(error instanceof BidError)) throw new Error(`expected a BidError, got ${String(error)}`)
  return error.code
}

describe('all-or-nothing bidding rules', () => {
  it('bids the entire available balance and holds it', async () => {
    const alice = await s.bidder(500)
    const auction = await s.liveAuction()

    const { response } = await bid(alice.id, auction.id, 500)

    expect(response.bid).toMatchObject({ amount: 500, status: 'LEADING' })
    expect(response.auction).toMatchObject({
      currentBid: 500,
      bidCount: 1,
      leader: { id: alice.id },
    })
    expect(response.balance).toEqual({ availableBalance: 0, heldBalance: 500 })
    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 0,
      heldBalance: 500,
    })
  })

  it('releases the previous leader’s hold when they are outbid, and notifies them', async () => {
    const alice = await s.bidder(500, 'Alice')
    const bruno = await s.bidder(800, 'Bruno')
    const auction = await s.liveAuction()
    await bid(alice.id, auction.id, 500)

    const outcome = await bid(bruno.id, auction.id, 800)

    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 500,
      heldBalance: 0,
    })
    const bids = await s.db.bid.findMany({
      where: { auctionId: auction.id },
      orderBy: { amount: 'asc' },
    })
    expect(bids.map((b) => [b.amount, b.status])).toEqual([
      [500, 'OUTBID'],
      [800, 'LEADING'],
    ])

    const { bus, events } = createRecordingBus()
    publishBid(bus, s.sandboxId, bruno.id, outcome)
    expect(events.map((e) => e.event)).toEqual([
      'bid:placed',
      'balance:updated',
      'outbid',
      'balance:updated',
    ])
    expect(events[2]).toMatchObject({
      room: `sbx:${s.sandboxId}:user:${alice.id}`,
      payload: { released: 500, newAmount: 800, by: { displayName: 'Bruno' } },
    })
  })

  it('rejects a bid that does not beat the current bid', async () => {
    const alice = await s.bidder(500)
    const bruno = await s.bidder(500)
    const auction = await s.liveAuction()
    await bid(alice.id, auction.id, 500)
    expect(await codeOf(bid(bruno.id, auction.id, 500))).toBe('NOT_HIGHER_THAN_CURRENT')
  })

  it('rejects a balance below the starting bid', async () => {
    const alice = await s.bidder(50)
    const auction = await s.liveAuction({ startingBid: 100 })
    expect(await codeOf(bid(alice.id, auction.id, 50))).toBe('BELOW_STARTING_BID')
  })

  it('refuses when the balance changed since the client last saw it', async () => {
    const alice = await s.bidder(500)
    const auction = await s.liveAuction()
    expect(await codeOf(bid(alice.id, auction.id, 400))).toBe('BALANCE_CHANGED')
  })

  it('refuses users with nothing available (their funds are all held)', async () => {
    const alice = await s.bidder(500)
    const [first, second] = [await s.liveAuction(), await s.liveAuction()]
    await bid(alice.id, first.id, 500)
    expect(await codeOf(bid(alice.id, second.id, 500))).toBe('NO_BALANCE')
  })

  it('does not let the leader outbid themselves', async () => {
    const alice = await s.bidder(500)
    const auction = await s.liveAuction()
    await bid(alice.id, auction.id, 500)
    await s.db.user.update({ where: { id: alice.id }, data: { availableBalance: 900 } })
    await s.db.ledgerEntry.create({
      data: { sandboxId: s.sandboxId, userId: alice.id, type: 'GRANT', amount: 900 },
    })
    expect(await codeOf(bid(alice.id, auction.id, 900))).toBe('ALREADY_LEADING')
  })

  it('does not let admins bid', async () => {
    const auction = await s.liveAuction()
    expect(await codeOf(bid(s.admin.id, auction.id, 1))).toBe('ADMIN_CANNOT_BID')
  })

  it('rejects bids on auctions that are not live, including ones past their end time', async () => {
    const alice = await s.bidder(500)
    const upcoming = await s.upcomingAuction()
    expect(await codeOf(bid(alice.id, upcoming.id, 500))).toBe('AUCTION_NOT_LIVE')

    // Still marked LIVE because the scheduler has not run yet, but the clock says it is over.
    const expired = await s.liveAuction({ endsInMs: -1000 })
    expect(await codeOf(bid(alice.id, expired.id, 500))).toBe('AUCTION_NOT_LIVE')
  })
})

describe('concurrent bidding', () => {
  /**
   * Fires every bid at the same instant. Whatever interleaving MySQL picks, the result must be a
   * single consistent auction: one leader, the highest successful amount on top, and every
   * balance reconciled with the ledger (checked in afterEach).
   */
  it.each([1, 2, 3])(
    'keeps one consistent leader when 12 bidders bid at once (round %i)',
    async () => {
      const balances = [100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1100, 1200]
      const bidders = await Promise.all(balances.map((b) => s.bidder(b)))
      const auction = await s.liveAuction()

      const results = await Promise.allSettled(
        [...bidders].reverse().map((u) => bid(u.id, auction.id, u.availableBalance)),
      )

      const succeeded = results.filter((r) => r.status === 'fulfilled')
      const failures = results.flatMap((r) => (r.status === 'rejected' ? [r.reason] : []))
      expect(succeeded.length).toBeGreaterThanOrEqual(1)
      for (const failure of failures) {
        expect(failure).toBeInstanceOf(BidError)
        expect(['NOT_HIGHER_THAN_CURRENT', 'CONFLICT']).toContain((failure as BidError).code)
      }

      const final = await s.db.auction.findUniqueOrThrow({ where: { id: auction.id } })
      const bids = await s.db.bid.findMany({ where: { auctionId: auction.id } })
      const leading = bids.filter((b) => b.status === 'LEADING')

      expect(bids).toHaveLength(succeeded.length)
      expect(final.bidCount).toBe(succeeded.length)
      expect(leading).toHaveLength(1)
      expect(final.currentBid).toBe(Math.max(...bids.map((b) => b.amount)))
      expect(final.currentLeaderId).toBe(leading[0]!.userId)
      expect(new Set(bids.map((b) => b.amount)).size).toBe(bids.length) // no two equal winners
    },
  )

  it('lets exactly one of two identical simultaneous bids win', async () => {
    const [alice, bruno] = [await s.bidder(500), await s.bidder(500)]
    const auction = await s.liveAuction()

    const results = await Promise.allSettled([
      bid(alice.id, auction.id, 500),
      bid(bruno.id, auction.id, 500),
    ])

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await s.db.bid.count({ where: { auctionId: auction.id } })).toBe(1)
  })

  it('does not let one user spend the same balance on two auctions at once', async () => {
    const alice = await s.bidder(500)
    const [first, second] = [await s.liveAuction(), await s.liveAuction()]

    const results = await Promise.allSettled([
      bid(alice.id, first.id, 500),
      bid(alice.id, second.id, 500),
    ])

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 0,
      heldBalance: 500,
    })
    expect(await s.db.bid.count({ where: { userId: alice.id } })).toBe(1)
  })
})
