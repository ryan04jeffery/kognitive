import {
  adminAuctionSchema,
  adminTeamSchema,
  adminUserSchema,
  auctionDetailSchema,
  reviewViewSchema,
  winSchema,
  type Analytics,
} from '@auction-house/shared'
import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createApp } from '../../app'
import { createRecordingBus } from '../../realtime/bus'
import { createTestPrisma } from '../../test/db'
import { balanceViolations, createScenario, type Scenario } from '../../test/fixtures'
import { placeBid } from '../auctions/bidding.service'
import { settleAuction } from '../auctions/settlement.service'
import { createSession } from '../auth/session.service'

const prisma = createTestPrisma()
afterAll(() => prisma.$disconnect())

const MINUTE = 60_000
let s: Scenario
let recorder: ReturnType<typeof createRecordingBus>
let app: ReturnType<typeof createApp>
let adminToken: string

beforeEach(async () => {
  s = await createScenario(prisma)
  recorder = createRecordingBus()
  app = createApp({ prisma, bus: recorder.bus })
  adminToken = await tokenFor(s.admin.id)
})
afterEach(() => s.cleanup())

const tokenFor = async (userId: string) => (await createSession(s.db, userId)).token
const url = (path: string) => `/api/s/${s.sandboxId}${path}`
const as = (token: string) => ({
  get: (path: string) => request(app).get(url(path)).set('Authorization', `Bearer ${token}`),
  post: (path: string, body: object = {}) =>
    request(app).post(url(path)).set('Authorization', `Bearer ${token}`).send(body),
  patch: (path: string, body: object) =>
    request(app).patch(url(path)).set('Authorization', `Bearer ${token}`).send(body),
  put: (path: string, body: object) =>
    request(app).put(url(path)).set('Authorization', `Bearer ${token}`).send(body),
  delete: (path: string) => request(app).delete(url(path)).set('Authorization', `Bearer ${token}`),
})
const admin = () => as(adminToken)
const iso = (offsetMs: number) => new Date(Date.now() + offsetMs).toISOString()

/** An auction that ended with nobody bidding. */
const unsoldAuction = () =>
  s.db.auction.create({
    data: {
      sandboxId: s.sandboxId,
      title: 'Dusty lamp',
      description: 'Nobody wanted it',
      category: 'Home',
      teamId: s.homeTeam.id,
      marketValue: 120,
      startingBid: 40,
      startsAt: new Date(Date.now() - 60 * MINUTE),
      endsAt: new Date(Date.now() - MINUTE),
      status: 'ENDED',
      resolution: 'UNSOLD',
    },
  })

/** A bidder who has won one auction, plus the resulting order. */
const wonAuction = async (balance = 300) => {
  const bidder = await s.bidder(balance, 'Winner')
  const auction = await s.liveAuction({ startingBid: 50 })
  await placeBid(s.db, { auctionId: auction.id, userId: bidder.id, amount: balance })
  await settleAuction(s.db, auction.id, new Date(Date.now() + 60 * MINUTE))
  const order = await s.db.order.findFirstOrThrow({ where: { auctionId: auction.id } })
  return { bidder, auction, order }
}

const auctionInput = () => ({
  title: 'Mechanical keyboard',
  description: 'Hot-swappable switches, barely used.',
  category: 'Tech',
  teamId: s.homeTeam.id,
  marketValue: 200,
  startingBid: 60,
})

describe('admin access', () => {
  it('rejects bidders from every admin route', async () => {
    const bidder = as(await tokenFor((await s.bidder(100)).id))
    for (const path of ['/admin/analytics', '/admin/users', '/admin/teams', '/admin/reviews']) {
      const res = await bidder.get(path)
      expect({ path, status: res.status }).toEqual({ path, status: 403 })
    }
    expect((await bidder.post('/admin/auctions', auctionInput())).status).toBe(403)
    expect((await request(app).get(url('/admin/users'))).status).toBe(401)
  })
})

describe('admin auctions', () => {
  it('creates an upcoming auction and announces it', async () => {
    const res = await admin().post('/admin/auctions', {
      ...auctionInput(),
      startsAt: iso(10 * MINUTE),
      endsAt: iso(70 * MINUTE),
    })
    expect(res.status).toBe(201)
    const auction = adminAuctionSchema.parse(res.body)
    expect(auction.status).toBe('UPCOMING')
    expect(recorder.events).toEqual([
      { room: `sbx:${s.sandboxId}:global`, event: 'auction:created', payload: auction },
    ])
  })

  it('starts an auction immediately when its start time has passed', async () => {
    const res = await admin().post('/admin/auctions', {
      ...auctionInput(),
      startsAt: iso(-MINUTE),
      endsAt: iso(30 * MINUTE),
    })
    expect(adminAuctionSchema.parse(res.body).status).toBe('LIVE')
  })

  it('validates times and amounts', async () => {
    const endsBeforeStart = await admin().post('/admin/auctions', {
      ...auctionInput(),
      startsAt: iso(60 * MINUTE),
      endsAt: iso(10 * MINUTE),
    })
    expect(endsBeforeStart.status).toBe(400)
    const inThePast = await admin().post('/admin/auctions', {
      ...auctionInput(),
      startsAt: iso(-60 * MINUTE),
      endsAt: iso(-10 * MINUTE),
    })
    expect(inThePast.status).toBe(400)
    const badCategory = await admin().post('/admin/auctions', {
      ...auctionInput(),
      category: 'Weapons',
      startsAt: iso(MINUTE),
      endsAt: iso(60 * MINUTE),
    })
    expect(badCategory.status).toBe(400)
  })

  it('needs a team from this sandbox', async () => {
    const times = { startsAt: iso(MINUTE), endsAt: iso(60 * MINUTE) }
    const { teamId: _teamId, ...noTeam } = auctionInput()
    expect((await admin().post('/admin/auctions', { ...noTeam, ...times })).status).toBe(400)
    const unknown = await admin().post('/admin/auctions', {
      ...auctionInput(),
      ...times,
      teamId: 'not-a-team',
    })
    expect(unknown.status).toBe(400)

    const res = await admin().post('/admin/auctions', { ...auctionInput(), ...times })
    expect(adminAuctionSchema.parse(res.body).team).toMatchObject({ id: s.homeTeam.id })
  })

  it('lets the team change until someone bids', async () => {
    const other = await s.team('Owls')
    const auction = await s.liveAuction()
    const moved = await admin().patch(`/admin/auctions/${auction.id}`, { teamId: other.id })
    expect(adminAuctionSchema.parse(moved.body).team.name).toBe('Owls')

    await placeBid(s.db, {
      auctionId: auction.id,
      userId: (await s.bidder(100, 'Owl', other.id)).id,
      amount: 50,
    })
    const locked = await admin().patch(`/admin/auctions/${auction.id}`, {
      teamId: s.homeTeam.id,
    })
    expect(locked.status).toBe(409)
  })

  it('locks the start time and starting bid once bidding has begun', async () => {
    const auction = await s.liveAuction({ startingBid: 20 })
    const bidder = await s.bidder(100)
    await placeBid(s.db, { auctionId: auction.id, userId: bidder.id, amount: 100 })

    const res = await admin().patch(`/admin/auctions/${auction.id}`, { startingBid: 5 })
    expect(res.status).toBe(409)

    const extended = await admin().patch(`/admin/auctions/${auction.id}`, {
      title: 'Renamed item',
      endsAt: iso(120 * MINUTE),
    })
    expect(extended.status).toBe(200)
    expect(adminAuctionSchema.parse(extended.body)).toMatchObject({
      title: 'Renamed item',
      currentBid: 100,
    })
    expect(recorder.events.at(-1)?.event).toBe('auction:updated')
  })

  it('refuses to edit finished auctions and only deletes ones that have not started', async () => {
    const unsold = await unsoldAuction()
    expect((await admin().patch(`/admin/auctions/${unsold.id}`, { title: 'New' })).status).toBe(409)

    const live = await s.liveAuction()
    expect((await admin().delete(`/admin/auctions/${live.id}`)).status).toBe(409)

    const upcoming = await s.upcomingAuction()
    expect((await admin().delete(`/admin/auctions/${upcoming.id}`)).status).toBe(204)
    expect(await s.db.auction.findUnique({ where: { id: upcoming.id } })).toBeNull()
    expect(recorder.events.at(-1)).toMatchObject({
      event: 'auction:deleted',
      payload: { auctionId: upcoming.id },
    })
  })
})

describe('unsold items', () => {
  it('relists an unsold item as a new auction, once', async () => {
    const original = await unsoldAuction()
    const body = { startsAt: iso(-MINUTE), endsAt: iso(60 * MINUTE), startingBid: 20 }

    const res = await admin().post(`/admin/auctions/${original.id}/relist`, body)
    expect(res.status).toBe(201)
    const { original: before, relisted } = z
      .object({ original: adminAuctionSchema, relisted: adminAuctionSchema })
      .parse(res.body)
    expect(before.resolution).toBe('RELISTED')
    expect(relisted).toMatchObject({
      title: 'Dusty lamp',
      status: 'LIVE',
      startingBid: 20,
      relistedFromId: original.id,
    })

    const again = await admin().post(`/admin/auctions/${original.id}/relist`, body)
    expect(again.status).toBe(409)
  })

  it('reassigns an unsold item, charging the user through the ledger', async () => {
    const original = await unsoldAuction()
    const bidder = await s.bidder(150, 'Lucky')

    const res = await admin().post(`/admin/auctions/${original.id}/reassign`, {
      userId: bidder.id,
      price: 60,
    })
    expect(res.status).toBe(200)
    expect(adminAuctionSchema.parse(res.body)).toMatchObject({
      resolution: 'REASSIGNED',
      currentBid: 60,
      winner: { id: bidder.id },
    })

    const user = await s.db.user.findUniqueOrThrow({ where: { id: bidder.id } })
    expect(user).toMatchObject({ availableBalance: 90, heldBalance: 0 })
    expect(await s.db.order.count({ where: { userId: bidder.id, amount: 60 } })).toBe(1)
    expect(await balanceViolations(s.db)).toEqual([])
    expect(recorder.events.map((e) => e.event)).toEqual([
      'auction:updated',
      'auction:won',
      'balance:updated',
    ])
  })

  it('refuses to reassign for more than the user has', async () => {
    const original = await unsoldAuction()
    const bidder = await s.bidder(30)
    const res = await admin().post(`/admin/auctions/${original.id}/reassign`, {
      userId: bidder.id,
      price: 31,
    })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('INSUFFICIENT_FUNDS')
    const after = await s.db.auction.findUniqueOrThrow({ where: { id: original.id } })
    expect(after.resolution).toBe('UNSOLD')
  })

  it('only reassigns to someone in the auction’s team', async () => {
    const original = await unsoldAuction()
    const outsider = await s.bidder(500, 'Outsider', null)
    const res = await admin().post(`/admin/auctions/${original.id}/reassign`, {
      userId: outsider.id,
      price: 40,
    })
    expect(res.status).toBe(409)
    expect(res.body.error.code).toBe('WRONG_TEAM')
  })
})

describe('admin users', () => {
  it('creates a user with an opening grant recorded in the ledger', async () => {
    const team = await s.team('Red')
    const res = await admin().post('/admin/users', {
      displayName: 'New Person',
      email: 'New@Example.com',
      role: 'USER',
      teamId: team.id,
      availableBalance: 250,
    })
    expect(res.status).toBe(201)
    expect(adminUserSchema.parse(res.body)).toMatchObject({
      email: 'new@example.com',
      availableBalance: 250,
      team: { id: team.id },
    })
    expect(await balanceViolations(s.db)).toEqual([])

    const duplicate = await admin().post('/admin/users', {
      displayName: 'Copy',
      email: 'new@example.com',
      role: 'USER',
      teamId: null,
      availableBalance: 0,
    })
    expect(duplicate.status).toBe(409)
  })

  it('sets balances with a signed ledger adjustment and notifies the user', async () => {
    const bidder = await s.bidder(200)
    for (const target of [500, 120]) {
      const res = await admin().put(`/admin/users/${bidder.id}/balance`, {
        availableBalance: target,
      })
      expect(res.body).toEqual({ availableBalance: target, heldBalance: 0 })
    }
    const adjustments = await s.db.ledgerEntry.findMany({
      where: { userId: bidder.id, type: 'ADJUST' },
      orderBy: { createdAt: 'asc' },
    })
    expect(adjustments.map((a) => a.amount).sort((a, b) => a - b)).toEqual([-380, 300])
    expect(await balanceViolations(s.db)).toEqual([])
    expect(recorder.events.at(-1)).toMatchObject({
      room: `sbx:${s.sandboxId}:user:${bidder.id}`,
      event: 'balance:updated',
    })
  })

  it('moves a user between teams, including their live connections', async () => {
    const [red, blue] = [await s.team('Red'), await s.team('Blue')]
    const bidder = await s.bidder(0, 'Mover', red.id)

    const res = await admin().patch(`/admin/users/${bidder.id}`, { teamId: blue.id })
    expect(adminUserSchema.parse(res.body).team?.id).toBe(blue.id)
    expect(recorder.moves).toEqual([{ userId: bidder.id, fromTeamId: red.id, toTeamId: blue.id }])
    expect(recorder.events).toContainEqual({
      room: `sbx:${s.sandboxId}:user:${bidder.id}`,
      event: 'profile:updated',
      payload: undefined,
    })
  })

  it('never leaves a sandbox without an admin', async () => {
    const res = await admin().patch(`/admin/users/${s.admin.id}`, { role: 'USER' })
    expect(res.status).toBe(409)
  })

  it('rejects teams from another sandbox', async () => {
    const other = await createScenario(prisma)
    try {
      const foreignTeam = await other.team('Elsewhere')
      const bidder = await s.bidder(0)
      const res = await admin().patch(`/admin/users/${bidder.id}`, { teamId: foreignTeam.id })
      expect(res.status).toBe(404)
    } finally {
      await other.cleanup()
    }
  })
})

describe('admin teams', () => {
  it('creates, renames and deletes teams; members are moved out of the room', async () => {
    const created = await admin().post('/admin/teams', { name: 'Owls', color: 'teal' })
    expect(created.status).toBe(201)
    const team = adminTeamSchema.parse(created.body)

    expect((await admin().post('/admin/teams', { name: 'Owls', color: 'rose' })).status).toBe(409)
    expect((await admin().post('/admin/teams', { name: 'Bad', color: 'plaid' })).status).toBe(400)

    const member = await s.bidder(0, 'Owl one', team.id)
    const renamed = await admin().patch(`/admin/teams/${team.id}`, { name: 'Night Owls' })
    expect(adminTeamSchema.parse(renamed.body)).toMatchObject({
      name: 'Night Owls',
      members: [{ id: member.id }],
    })

    expect((await admin().delete(`/admin/teams/${team.id}`)).status).toBe(204)
    const after = await s.db.user.findUniqueOrThrow({ where: { id: member.id } })
    expect(after.teamId).toBeNull()
    expect(recorder.moves).toEqual([{ userId: member.id, fromTeamId: team.id, toTeamId: null }])
  })

  it('keeps a team that still has auctions', async () => {
    await s.liveAuction()
    const res = await admin().delete(`/admin/teams/${s.homeTeam.id}`)
    expect(res.status).toBe(409)
    expect(await s.db.team.count({ where: { id: s.homeTeam.id } })).toBe(1)
  })
})

describe('wins and reviews', () => {
  it('lists a bidder’s wins and lets them choose delivery', async () => {
    const { bidder, order } = await wonAuction()
    const me = as(await tokenFor(bidder.id))

    const wins = z.array(winSchema).parse((await me.get('/me/wins')).body)
    expect(wins).toHaveLength(1)
    expect(wins[0]).toMatchObject({ orderId: order.id, amount: 300, deliveryMethod: null })

    const missingNote = await me.put(`/me/wins/${order.id}/delivery`, { method: 'COURIER' })
    expect(missingNote.status).toBe(400)
    const ok = await me.put(`/me/wins/${order.id}/delivery`, {
      method: 'COURIER',
      note: '12 Library Lane, room 4',
    })
    expect(ok.status).toBe(204)
    const [win] = z.array(winSchema).parse((await me.get('/me/wins')).body)
    expect(win).toMatchObject({
      deliveryMethod: 'COURIER',
      deliveryNote: '12 Library Lane, room 4',
    })
  })

  it('hides other people’s orders', async () => {
    const { order } = await wonAuction()
    const stranger = as(await tokenFor((await s.bidder(0)).id))
    expect((await stranger.put(`/me/wins/${order.id}/delivery`, { method: 'PICKUP' })).status).toBe(
      404,
    )
    expect(
      (await stranger.post(`/me/wins/${order.id}/review`, { rating: 5, body: 'Not even mine!' }))
        .status,
    ).toBe(404)
  })

  it('shows a review publicly only after an admin approves it', async () => {
    const { bidder, auction, order } = await wonAuction()
    const me = as(await tokenFor(bidder.id))
    const review = { rating: 4, body: 'Works great, slight scuff on the side.' }

    expect((await me.post(`/me/wins/${order.id}/review`, review)).status).toBe(201)
    expect((await me.post(`/me/wins/${order.id}/review`, review)).status).toBe(409)

    const detail = async () =>
      auctionDetailSchema.parse((await me.get(`/auctions/${auction.id}`)).body)
    expect((await detail()).reviews).toEqual([])

    const pending = z
      .array(reviewViewSchema)
      .parse((await admin().get('/admin/reviews?status=PENDING')).body)
    expect(pending).toHaveLength(1)
    expect(pending[0]).toMatchObject({ rating: 4, author: { id: bidder.id } })

    const approve = await admin().patch(`/admin/reviews/${pending[0]!.id}`, { status: 'APPROVED' })
    expect(approve.status).toBe(204)
    expect((await detail()).reviews).toMatchObject([{ rating: 4, author: { id: bidder.id } }])
  })
})

describe('analytics', () => {
  it('agrees with the underlying bids, orders and balances', async () => {
    const red = await s.team('Red')
    const alice = await s.bidder(300, 'Alice', red.id)
    const bruno = await s.bidder(200, 'Bruno', red.id)
    const auction = await s.liveAuction({ startingBid: 10, teamId: red.id })
    await placeBid(s.db, { auctionId: auction.id, userId: bruno.id, amount: 200 })
    await placeBid(s.db, { auctionId: auction.id, userId: alice.id, amount: 300 })
    await settleAuction(s.db, auction.id, new Date(Date.now() + 60 * MINUTE))
    await unsoldAuction()
    await s.upcomingAuction()

    const res = await admin().get('/admin/analytics')
    expect(res.status).toBe(200)
    const analytics = res.body as Analytics

    expect(analytics.kpis).toMatchObject({
      liveAuctions: 0,
      upcomingAuctions: 1,
      bidsLast24h: 2,
      activeBiddersLast24h: 2,
      creditsInCirculation: 200, // Bruno's refunded bid; Alice spent all of hers
      creditsSpent: 300,
      unsoldAwaitingAction: 1,
      pendingReviews: 0,
    })
    expect(analytics.bidsPerHour).toHaveLength(24)
    expect(analytics.bidsPerHour.reduce((t, h) => t + h.bids, 0)).toBe(2)
    expect(analytics.dailySales).toHaveLength(14)
    expect(analytics.dailySales.reduce((t, d) => t + d.revenue, 0)).toBe(300)
    expect(analytics.categoryRevenue).toEqual([{ category: 'Tech', revenue: 300, itemsSold: 1 }])
    expect(analytics.teamLeaderboard).toMatchObject([
      { team: { name: 'Red' }, spent: 300, wins: 1, members: 2 },
      { team: { name: 'Home team' }, spent: 0, wins: 0, members: 0 },
    ])
    expect(analytics.topBidders.map((b) => [b.user.displayName, b.spent, b.bids])).toEqual([
      ['Alice', 300, 1],
      ['Bruno', 0, 1],
    ])
  })
})
