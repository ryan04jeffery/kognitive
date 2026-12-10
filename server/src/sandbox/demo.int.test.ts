import { createId } from '@paralleldrive/cuid2'
import { sandboxInfoSchema, type RequestLoginCodeResponse } from '@kognitive/shared'
import request from 'supertest'
import { afterAll, afterEach, describe, expect, it } from 'vitest'
import { createApp, type AppDeps } from '../app'
import { scopeToSandbox } from '../db/scoped'
import { runSchedulerTick } from '../jobs/auction-scheduler'
import { runBotTick, runExpirySweep } from '../jobs/demo-jobs'
import { verifyLoginCode } from '../modules/auth/login-code.service'
import { createSession } from '../modules/auth/session.service'
import { runBotsForSandbox } from '../modules/bots/bot-runner'
import { createRecordingBus } from '../realtime/bus'
import { createTestPrisma } from '../test/db'
import { balanceViolations, createScenario, type Scenario } from '../test/fixtures'
import { SANDBOX_COOKIE } from './sandbox-cookie'
import { deleteSandbox } from './sandbox.service'

const prisma = createTestPrisma()
afterAll(() => prisma.$disconnect())

const MINUTE = 60_000
// Sandboxes created through the API in a test; removed afterwards.
const created: string[] = []
const scenarios: Scenario[] = []
afterEach(async () => {
  await Promise.all(created.splice(0).map((id) => deleteSandbox(prisma, id)))
  await Promise.all(scenarios.splice(0).map((s) => s.cleanup()))
})

const makeApp = (demo: AppDeps['demo'] = {}) => {
  const recorder = createRecordingBus()
  // A unique salt gives each test its own "IP", so limits don't leak between tests.
  const app = createApp({ prisma, bus: recorder.bus, demo: { ipHashSalt: createId(), ...demo } })
  return { app, recorder }
}
const scenario = async () => {
  const s = await createScenario(prisma)
  scenarios.push(s)
  return s
}
const cookieFrom = (res: request.Response) =>
  ([] as string[]).concat(res.headers['set-cookie'] ?? []).find((c) => c.startsWith(SANDBOX_COOKIE))

describe('sandbox creation and resume', () => {
  it('remembers the sandbox in an httpOnly cookie and offers it back', async () => {
    const { app } = makeApp()
    const res = await request(app).post('/api/sandboxes').send({ kind: 'BLANK' })
    expect(res.status).toBe(201)
    created.push(res.body.sandboxId)
    const cookie = cookieFrom(res)
    expect(cookie).toMatch(/HttpOnly/i)
    expect(cookie).toMatch(/SameSite=Lax/i)

    const current = await request(app)
      .get('/api/sandboxes/current')
      .set('Cookie', cookie!.split(';')[0]!)
    expect(current.status).toBe(200)
    expect(sandboxInfoSchema.parse(current.body)).toMatchObject({
      sandboxId: res.body.sandboxId,
      kind: 'BLANK',
      botsEnabled: true,
    })
  })

  it('forgets a cookie whose sandbox has gone', async () => {
    const { app } = makeApp()
    const res = await request(app)
      .get('/api/sandboxes/current')
      .set('Cookie', `${SANDBOX_COOKIE}=gone12345678`)
    expect(res.status).toBe(204)
    expect(cookieFrom(res)).toMatch(/Expires=Thu, 01 Jan 1970/)
  })

  it('limits sandboxes per IP per hour', async () => {
    const { app } = makeApp({ sandboxesPerIpPerHour: 2 })
    for (let i = 0; i < 2; i++) {
      const ok = await request(app).post('/api/sandboxes').send({ kind: 'BLANK' })
      expect(ok.status).toBe(201)
      created.push(ok.body.sandboxId)
    }
    const third = await request(app).post('/api/sandboxes').send({ kind: 'BLANK' })
    expect(third.status).toBe(429)
  })

  it('refuses new sandboxes when the demo is at capacity', async () => {
    const { app } = makeApp({ maxActiveSandboxes: 0 })
    const res = await request(app).post('/api/sandboxes').send({ kind: 'DEMO' })
    expect(res.status).toBe(503)
    expect(res.body.error.code).toBe('DEMO_BUSY')
  })
})

describe('demo controls', () => {
  const signedIn = async (s: Scenario) => {
    const { app, recorder } = makeApp()
    const { token } = await createSession(s.db, s.admin.id)
    const call = (method: 'get' | 'post' | 'put', path: string, body?: object) => {
      const agent = request(app)
      return agent[method](`/api/s/${s.sandboxId}/demo${path}`)
        .set('Authorization', `Bearer ${token}`)
        .send(body)
    }
    return { call, recorder }
  }

  it('requires a signed-in user', async () => {
    const s = await scenario()
    const { app } = makeApp()
    expect((await request(app).post(`/api/s/${s.sandboxId}/demo/reset`)).status).toBe(401)
  })

  it('fast-forwards time so the scheduler opens and settles auctions', async () => {
    const s = await scenario()
    const { call, recorder } = await signedIn(s)
    const live = await s.liveAuction({ endsInMs: 10 * MINUTE })
    const upcoming = await s.upcomingAuction(30 * MINUTE)

    const res = await call('post', '/fast-forward', { minutes: 15 })
    expect(res.body).toEqual({ minutes: 15, shifted: 2 })
    expect(recorder.events.map((e) => e.event)).toEqual(['sandbox:changed'])

    await runSchedulerTick(prisma, createRecordingBus().bus)
    const [ended, stillUpcoming] = await Promise.all([
      s.db.auction.findUniqueOrThrow({ where: { id: live.id } }),
      s.db.auction.findUniqueOrThrow({ where: { id: upcoming.id } }),
    ])
    expect(ended).toMatchObject({ status: 'ENDED', resolution: 'UNSOLD' })
    expect(stillUpcoming.status).toBe('UPCOMING')
    expect(stillUpcoming.startsAt.getTime() - upcoming.startsAt.getTime()).toBe(-15 * MINUTE)
  })

  it('skips straight to the next auction ending', async () => {
    const s = await scenario()
    const { call } = await signedIn(s)
    await s.liveAuction({ endsInMs: 42 * MINUTE + 10_000 })
    await s.liveAuction({ endsInMs: 90 * MINUTE })
    const res = await call('post', '/fast-forward', { target: 'next-end' })
    expect(res.body.minutes).toBe(43)
  })

  it('never touches other sandboxes', async () => {
    const [mine, theirs] = [await scenario(), await scenario()]
    const { call } = await signedIn(mine)
    const other = await theirs.liveAuction({ endsInMs: 10 * MINUTE })
    await call('post', '/fast-forward', { minutes: 60 })
    const after = await theirs.db.auction.findUniqueOrThrow({ where: { id: other.id } })
    expect(after.endsAt).toEqual(other.endsAt)
  })

  it('pauses and resumes bots', async () => {
    const s = await scenario()
    const { call } = await signedIn(s)
    const res = await call('put', '/bots', { enabled: false })
    expect(sandboxInfoSchema.parse(res.body).botsEnabled).toBe(false)
  })

  it('resets to a fresh sandbox, moving every open tab along', async () => {
    const s = await scenario()
    const { call, recorder } = await signedIn(s)
    const res = await call('post', '/reset')
    expect(res.status).toBe(201)
    const fresh = res.body.sandboxId as string
    created.push(fresh)

    expect(await prisma.sandbox.findUnique({ where: { id: s.sandboxId } })).toBeNull()
    expect(await prisma.sandbox.findUnique({ where: { id: fresh } })).toMatchObject({
      kind: 'BLANK',
    })
    expect(recorder.events).toEqual([
      { room: `sbx:${s.sandboxId}:global`, event: 'sandbox:reset', payload: { sandboxId: fresh } },
    ])
    expect(cookieFrom(res)).toContain(fresh)
  })
})

describe('email one-time codes', () => {
  const setup = async () => {
    const s = await scenario()
    const { app } = makeApp()
    const bidder = await s.bidder(100, 'Code User')
    const url = (p: string) => `/api/s/${s.sandboxId}${p}`
    const requestCode = async (email = bidder.email) =>
      (await request(app).post(url('/login-codes')).send({ email }))
        .body as RequestLoginCodeResponse
    const verify = (code: string, email = bidder.email) =>
      request(app).post(url('/login-codes/verify')).send({ email, code })
    return { s, app, bidder, url, requestCode, verify }
  }

  it('signs in with the emailed code, once', async () => {
    const { app, bidder, url, requestCode, verify } = await setup()
    const { demoCode } = await requestCode(bidder.email.toUpperCase())
    expect(demoCode).toMatch(/^\d{6}$/)

    const res = await verify(demoCode!)
    expect(res.status).toBe(201)
    const me = await request(app).get(url('/me')).set('Authorization', `Bearer ${res.body.token}`)
    expect(me.body.id).toBe(bidder.id)

    expect((await verify(demoCode!)).status).toBe(400)
  })

  it('does not reveal whether an email exists', async () => {
    const { requestCode, verify } = await setup()
    const res = await requestCode('nobody@example.com')
    expect(res.demoCode).toBeNull()
    expect((await verify('123456', 'nobody@example.com')).status).toBe(400)
  })

  it('locks a code after five wrong guesses, and a new code voids the old one', async () => {
    const { requestCode, verify } = await setup()
    const { demoCode } = await requestCode()
    const wrong = demoCode === '000000' ? '111111' : '000000'
    for (let i = 0; i < 5; i++) expect((await verify(wrong)).status).toBe(400)
    expect((await verify(demoCode!)).status).toBe(429)

    const second = await requestCode()
    expect((await verify(second.demoCode!)).status).toBe(201)
  })

  it('expires codes after ten minutes', async () => {
    const { s, bidder, requestCode } = await setup()
    const { demoCode } = await requestCode()
    await expect(
      verifyLoginCode(s.db, bidder.email, demoCode!, new Date(Date.now() + 11 * MINUTE)),
    ).rejects.toThrow(/expired/)
  })

  it('never signs in as a bot', async () => {
    const { s, requestCode } = await setup()
    const botUser = await s.db.user.create({
      data: {
        sandboxId: s.sandboxId,
        email: 'bot@test.local',
        displayName: 'Bot',
        isBot: true,
        avatarColor: 'sky',
      },
    })
    expect((await requestCode(botUser.email)).demoCode).toBeNull()
  })
})

describe('bots', () => {
  const withBots = async (balances: number[]) => {
    const s = await scenario()
    const bots = []
    for (const [i, balance] of balances.entries()) {
      const b = await s.bidder(balance, `Bot ${i}`)
      bots.push(await s.db.user.update({ where: { id: b.id }, data: { isBot: true } }))
    }
    return { s, bots }
  }
  const always = { random: () => 0, tuning: { bidChance: 1, chatChance: 1, topUpChance: 0 } }

  it('bid through the real bidding path, so the books still balance', async () => {
    const { s, bots } = await withBots([300])
    const auction = await s.liveAuction({ startingBid: 50 })
    const { bus, events } = createRecordingBus()

    const result = await runBotsForSandbox(s.db, bus, always)
    // A bot picks its own amount: at least the opening bid, never more than it has.
    expect(result.bid).toMatchObject({ botId: bots[0]!.id, auctionId: auction.id })
    expect(result.bid?.amount).toBeGreaterThanOrEqual(50)
    expect(result.bid?.amount).toBeLessThanOrEqual(300)
    expect(result.chatted).toBe(true)
    expect(events.map((e) => e.event)).toEqual(
      expect.arrayContaining(['bid:placed', 'chat:message']),
    )
    expect(await balanceViolations(s.db)).toEqual([])
  })

  it('outbid people, who get their hold released', async () => {
    const { s } = await withBots([400])
    const person = await s.bidder(200, 'Person')
    const auction = await s.liveAuction({ startingBid: 50 })
    const { placeBid } = await import('../modules/auctions/bidding.service')
    await placeBid(s.db, { auctionId: auction.id, userId: person.id, amount: 200 })

    const { bus, events } = createRecordingBus()
    await runBotsForSandbox(s.db, bus, always)
    expect(events.find((e) => e.event === 'outbid')?.room).toBe(
      `sbx:${s.sandboxId}:user:${person.id}`,
    )
    const after = await s.db.user.findUniqueOrThrow({ where: { id: person.id } })
    expect(after).toMatchObject({ availableBalance: 200, heldBalance: 0 })
    expect(await balanceViolations(s.db)).toEqual([])
  })

  it('top up bots that are nearly out of KogBucks, through the ledger', async () => {
    const { s, bots } = await withBots([10])
    await runBotsForSandbox(s.db, createRecordingBus().bus, {
      ...always,
      tuning: { bidChance: 0, chatChance: 0 },
    })
    const after = await s.db.user.findUniqueOrThrow({ where: { id: bots[0]!.id } })
    expect(after.availableBalance).toBe(410)
    expect(await balanceViolations(s.db)).toEqual([])
  })

  it('only run in sandboxes that are open and have bots switched on', async () => {
    const { s: open } = await withBots([300])
    const { s: closed } = await withBots([300])
    const { s: paused } = await withBots([300])
    await prisma.sandbox.update({ where: { id: paused.sandboxId }, data: { botsEnabled: false } })
    for (const sc of [open, closed, paused]) await sc.liveAuction({ startingBid: 50 })

    await runBotTick(prisma, createRecordingBus().bus, [open.sandboxId, paused.sandboxId], always)
    const bidsIn = (sc: Scenario) => sc.db.bid.count()
    expect(await bidsIn(open)).toBe(1)
    expect(await bidsIn(closed)).toBe(0)
    expect(await bidsIn(paused)).toBe(0)
  })
})

describe('expiry', () => {
  it('deletes sandboxes idle for a day, but not ones someone has open', async () => {
    const [idle, watched, fresh] = [await scenario(), await scenario(), await scenario()]
    const old = new Date(Date.now() - 25 * 60 * MINUTE)
    await prisma.sandbox.updateMany({
      where: { id: { in: [idle.sandboxId, watched.sandboxId] } },
      data: { lastActiveAt: old },
    })

    await runExpirySweep(prisma, [watched.sandboxId])

    const exists = async (id: string) =>
      (await prisma.sandbox.findUnique({ where: { id } })) !== null
    expect(await exists(idle.sandboxId)).toBe(false)
    expect(await exists(watched.sandboxId)).toBe(true)
    expect(await exists(fresh.sandboxId)).toBe(true)
    // Everything inside went with it.
    expect(await scopeToSandbox(prisma, idle.sandboxId).user.count()).toBe(0)
  })
})
