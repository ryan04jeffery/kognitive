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

const bid = (userId: string, auctionId: string, amount: number) =>
  placeBid(s.db, { auctionId, userId, amount })

const codeOf = async (promise: Promise<unknown>) => {
  const error = await promise.then(
    () => null,
    (e: unknown) => e,
  )
  if (!(error instanceof BidError)) throw new Error(`expected a BidError, got ${String(error)}`)
  return error.code
}

describe('bidding rules', () => {
  it('holds only the amount bid, leaving the rest available', async () => {
    const alice = await s.bidder(500)
    const auction = await s.liveAuction()

    const { response } = await bid(alice.id, auction.id, 120)

    expect(response.bid).toMatchObject({ amount: 120, status: 'LEADING' })
    expect(response.auction).toMatchObject({
      currentBid: 120,
      bidCount: 1,
      leader: { id: alice.id },
    })
    expect(response.balance).toEqual({ availableBalance: 380, heldBalance: 120 })
    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 380,
      heldBalance: 120,
    })
  })

  it('lets one bidder lead several auctions at once from the same balance', async () => {
    const alice = await s.bidder(500)
    const [first, second] = [await s.liveAuction(), await s.liveAuction()]
    await bid(alice.id, first.id, 200)
    const { response } = await bid(alice.id, second.id, 300)
    expect(response.balance).toEqual({ availableBalance: 0, heldBalance: 500 })
  })

  it('releases the previous leader’s hold when they are outbid, and notifies them', async () => {
    const alice = await s.bidder(500, 'Alice')
    const bruno = await s.bidder(800, 'Bruno')
    const auction = await s.liveAuction()
    await bid(alice.id, auction.id, 300)

    const outcome = await bid(bruno.id, auction.id, 450)

    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 500,
      heldBalance: 0,
    })
    expect(await s.db.user.findUniqueOrThrow({ where: { id: bruno.id } })).toMatchObject({
      availableBalance: 350,
      heldBalance: 450,
    })
    const bids = await s.db.bid.findMany({
      where: { auctionId: auction.id },
      orderBy: { amount: 'asc' },
    })
    expect(bids.map((b) => [b.amount, b.status])).toEqual([
      [300, 'OUTBID'],
      [450, 'LEADING'],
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
      payload: { released: 300, newAmount: 450, by: { displayName: 'Bruno' } },
    })
  })

  it('needs at least the starting bid, then the current bid plus the step', async () => {
    const alice = await s.bidder(1000)
    const bruno = await s.bidder(1000)
    const auction = await s.liveAuction({ startingBid: 100 })

    expect(await codeOf(bid(alice.id, auction.id, 99))).toBe('BID_TOO_LOW')
    await bid(alice.id, auction.id, 100)

    // At 100 the step is 10, so 109 is too low and 110 is enough.
    expect(await codeOf(bid(bruno.id, auction.id, 100))).toBe('BID_TOO_LOW')
    expect(await codeOf(bid(bruno.id, auction.id, 109))).toBe('BID_TOO_LOW')
    const { response } = await bid(bruno.id, auction.id, 110)
    expect(response.auction.currentBid).toBe(110)
  })

  it('refuses a bid larger than the bidder’s available balance', async () => {
    const alice = await s.bidder(500)
    const [first, second] = [await s.liveAuction(), await s.liveAuction()]
    expect(await codeOf(bid(alice.id, first.id, 501))).toBe('INSUFFICIENT_FUNDS')

    // Held funds don't count: 400 of the 500 is tied up in the first auction.
    await bid(alice.id, first.id, 400)
    expect(await codeOf(bid(alice.id, second.id, 200))).toBe('INSUFFICIENT_FUNDS')
  })

  it('does not let the leader outbid themselves', async () => {
    const alice = await s.bidder(500)
    const auction = await s.liveAuction()
    await bid(alice.id, auction.id, 100)
    expect(await codeOf(bid(alice.id, auction.id, 300))).toBe('ALREADY_LEADING')
  })

  it('only lets members of the auction’s team bid', async () => {
    const owls = await s.team('Owls')
    const auction = await s.liveAuction({ teamId: owls.id })
    const outsider = await s.bidder(500)
    const teamless = await s.bidder(500, 'Loner', null)
    const owl = await s.bidder(500, 'Owl', owls.id)

    expect(await codeOf(bid(outsider.id, auction.id, 100))).toBe('WRONG_TEAM')
    expect(await codeOf(bid(teamless.id, auction.id, 100))).toBe('WRONG_TEAM')
    const { response } = await bid(owl.id, auction.id, 100)
    expect(response.auction.team).toMatchObject({ id: owls.id, name: 'Owls' })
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
        expect(['BID_TOO_LOW', 'CONFLICT']).toContain((failure as BidError).code)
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

  it('does not let one user spend the same KogBucks on two auctions at once', async () => {
    const alice = await s.bidder(500)
    const [first, second] = [await s.liveAuction(), await s.liveAuction()]

    // Each bid fits the balance on its own, but not both together.
    const results = await Promise.allSettled([
      bid(alice.id, first.id, 300),
      bid(alice.id, second.id, 300),
    ])

    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 200,
      heldBalance: 300,
    })
    expect(await s.db.bid.count({ where: { userId: alice.id } })).toBe(1)
  })
})
