import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { runSchedulerTick } from '../../jobs/auction-scheduler'
import { createRecordingBus } from '../../realtime/bus'
import { createTestPrisma } from '../../test/db'
import { balanceViolations, createScenario, type Scenario } from '../../test/fixtures'
import { placeBid } from './bidding.service'
import { settleAuction } from './settlement.service'

const prisma = createTestPrisma()
let s: Scenario

beforeEach(async () => {
  s = await createScenario(prisma)
})
afterEach(async () => {
  expect(await balanceViolations(s.db)).toEqual([])
  await s.cleanup()
})
afterAll(() => prisma.$disconnect())

const later = (ms: number) => new Date(Date.now() + ms)

describe('settling auctions', () => {
  it('captures the winner’s hold, marks the bid WON and creates an order', async () => {
    const alice = await s.bidder(300)
    const bruno = await s.bidder(700)
    const auction = await s.liveAuction({ endsInMs: 60_000 })
    await placeBid(s.db, { auctionId: auction.id, userId: alice.id, expectedAmount: 300 })
    await placeBid(s.db, { auctionId: auction.id, userId: bruno.id, expectedAmount: 700 })

    const settlement = await settleAuction(s.db, auction.id, later(61_000))

    expect(settlement?.auction).toMatchObject({
      status: 'ENDED',
      resolution: 'SOLD',
      winner: { id: bruno.id },
    })
    expect(await s.db.user.findUniqueOrThrow({ where: { id: bruno.id } })).toMatchObject({
      availableBalance: 0,
      heldBalance: 0,
    })
    // The loser was refunded when outbid and is untouched by settlement.
    expect(await s.db.user.findUniqueOrThrow({ where: { id: alice.id } })).toMatchObject({
      availableBalance: 300,
      heldBalance: 0,
    })
    expect(await s.db.order.findFirst({ where: { auctionId: auction.id } })).toMatchObject({
      userId: bruno.id,
      amount: 700,
      deliveryMethod: null,
    })
    expect(
      (
        await s.db.bid.findMany({ where: { auctionId: auction.id }, orderBy: { amount: 'asc' } })
      ).map((b) => b.status),
    ).toEqual(['OUTBID', 'WON'])
  })

  it('marks an auction with no bids as UNSOLD for the admin to handle', async () => {
    const auction = await s.liveAuction({ endsInMs: 1000 })
    const settlement = await settleAuction(s.db, auction.id, later(2000))
    expect(settlement?.auction).toMatchObject({
      status: 'ENDED',
      resolution: 'UNSOLD',
      winner: null,
    })
    expect(await s.db.order.count()).toBe(0)
  })

  it('does nothing before the end time and settles only once', async () => {
    const alice = await s.bidder(300)
    const auction = await s.liveAuction({ endsInMs: 60_000 })
    await placeBid(s.db, { auctionId: auction.id, userId: alice.id, expectedAmount: 300 })

    expect(await settleAuction(s.db, auction.id, later(30_000))).toBeNull()
    const results = await Promise.all([
      settleAuction(s.db, auction.id, later(61_000)),
      settleAuction(s.db, auction.id, later(61_000)),
    ])
    expect(results.filter(Boolean)).toHaveLength(1)
    expect(await s.db.order.count()).toBe(1)
  })
})

describe('scheduler tick', () => {
  it('opens due auctions, settles ended ones and broadcasts the changes', async () => {
    const alice = await s.bidder(300)
    const upcoming = await s.upcomingAuction(1000)
    const live = await s.liveAuction({ endsInMs: 1000 })
    await placeBid(s.db, { auctionId: live.id, userId: alice.id, expectedAmount: 300 })

    const { bus, events } = createRecordingBus()
    // Other sandboxes may have due auctions too; only look at this sandbox's events.
    await runSchedulerTick(prisma, bus, later(5000))
    const mine = events.filter((e) => e.room.startsWith(`sbx:${s.sandboxId}:`))

    expect(await s.db.auction.findUniqueOrThrow({ where: { id: upcoming.id } })).toMatchObject({
      status: 'LIVE',
    })
    expect(await s.db.auction.findUniqueOrThrow({ where: { id: live.id } })).toMatchObject({
      status: 'ENDED',
      winnerId: alice.id,
    })
    expect(mine.map((e) => e.event).sort()).toEqual(
      ['auction:updated', 'auction:updated', 'auction:won', 'balance:updated'].sort(),
    )
    expect(mine.find((e) => e.event === 'auction:won')?.room).toBe(
      `sbx:${s.sandboxId}:user:${alice.id}`,
    )
  })
})
