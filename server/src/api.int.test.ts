import {
  auctionDetailSchema,
  auctionSummarySchema,
  createSessionResponseSchema,
  meSchema,
  minimumBid,
  personaSchema,
  placeBidResponseSchema,
  type AuctionSummary,
  type Persona,
} from '@auction-house/shared'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { createApp } from './app'
import { createRecordingBus } from './realtime/bus'
import { deleteSandbox } from './sandbox/sandbox.service'
import { createTestPrisma } from './test/db'

/** Drives the real HTTP API end to end against a freshly created demo sandbox. */

const prisma = createTestPrisma()
const { bus, events } = createRecordingBus()
const app = createApp({ prisma, bus })
const created: string[] = []

const newSandbox = async (kind: 'DEMO' | 'BLANK' = 'DEMO') => {
  const res = await request(app).post('/api/sandboxes').send({ kind }).expect(201)
  created.push(res.body.sandboxId)
  return res.body.sandboxId as string
}

const signIn = async (sandboxId: string, userId: string) => {
  const res = await request(app).post(`/api/s/${sandboxId}/session`).send({ userId }).expect(201)
  return createSessionResponseSchema.parse(res.body)
}

let sandboxId: string
let personas: Persona[]

beforeAll(async () => {
  sandboxId = await newSandbox()
  const res = await request(app).get(`/api/s/${sandboxId}/personas`).expect(200)
  personas = z.array(personaSchema).parse(res.body)
})

afterAll(async () => {
  for (const id of created) await deleteSandbox(prisma, id)
  await prisma.$disconnect()
})

describe('sandbox + session API', () => {
  it('lists personas without bots, admin first', () => {
    expect(personas[0]!.role).toBe('ADMIN')
    expect(personas.length).toBe(9) // admin + 8 human personas
  })

  it('signs in as a persona and returns their balances', async () => {
    const alice = personas.find((p) => p.email.startsWith('alice@'))!
    const { token, me } = await signIn(sandboxId, alice.id)
    expect(me.id).toBe(alice.id)

    const res = await request(app)
      .get(`/api/s/${sandboxId}/me`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    expect(meSchema.parse(res.body).id).toBe(alice.id)
    expect(res.headers['x-server-time']).toBeDefined()
  })

  it('requires a session for auction routes', async () => {
    await request(app).get(`/api/s/${sandboxId}/auctions`).expect(401)
    await request(app)
      .get(`/api/s/${sandboxId}/auctions`)
      .set('Authorization', 'Bearer not-a-real-token')
      .expect(401)
  })

  it('rejects a session token from one sandbox when used on another', async () => {
    const other = await newSandbox('BLANK')
    const { token } = await signIn(sandboxId, personas[1]!.id)
    await request(app).get(`/api/s/${other}/me`).set('Authorization', `Bearer ${token}`).expect(401)
  })

  it('returns 404 for unknown sandboxes', async () => {
    const res = await request(app).get('/api/s/does-not-exist/personas').expect(404)
    expect(res.body.error.code).toBe('SANDBOX_NOT_FOUND')
  })
})

describe('auctions API', () => {
  it('lists live auctions by soonest end, with the shared contract', async () => {
    const { token } = await signIn(sandboxId, personas[1]!.id)
    const res = await request(app)
      .get(`/api/s/${sandboxId}/auctions?view=live&sort=ending-soon`)
      .set('Authorization', `Bearer ${token}`)
      .expect(200)
    const auctions = z.array(auctionSummarySchema).parse(res.body)
    expect(auctions.length).toBeGreaterThan(0)
    expect(auctions.every((a) => a.status === 'LIVE')).toBe(true)
    const ends = auctions.map((a) => a.endsAt)
    expect(ends).toEqual([...ends].sort())
  })

  it('orders upcoming auctions by start time by default, and ended ones most recent first', async () => {
    const { token } = await signIn(sandboxId, personas[1]!.id)
    const list = async (view: string) =>
      z
        .array(auctionSummarySchema)
        .parse(
          (
            await request(app)
              .get(`/api/s/${sandboxId}/auctions?view=${view}`)
              .set('Authorization', `Bearer ${token}`)
          ).body,
        )
    const starts = (await list('upcoming')).map((a) => a.startsAt)
    expect(starts).toEqual([...starts].sort())
    const ends = (await list('ended')).map((a) => a.endsAt)
    expect(ends).toEqual([...ends].sort().reverse())
  })

  it('rejects invalid query parameters with a 400', async () => {
    const { token } = await signIn(sandboxId, personas[1]!.id)
    const res = await request(app)
      .get(`/api/s/${sandboxId}/auctions?sort=cheapest-first`)
      .set('Authorization', `Bearer ${token}`)
      .expect(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
  })

  it('places a bid end to end and broadcasts it to the sandbox room', async () => {
    // Find a persona who can outbid some live auction right now.
    const sessions = await Promise.all(personas.slice(1).map((p) => signIn(sandboxId, p.id)))
    const { token: anyToken } = sessions[0]!
    const live = z
      .array(auctionSummarySchema)
      .parse(
        (
          await request(app)
            .get(`/api/s/${sandboxId}/auctions?view=live`)
            .set('Authorization', `Bearer ${anyToken}`)
        ).body,
      )

    let pick: { token: string; balance: number; auction: AuctionSummary } | undefined
    for (const { token, me } of sessions) {
      const auction = live.find(
        (a) =>
          a.team.id === me.team?.id &&
          a.leader?.id !== me.id &&
          me.availableBalance >= minimumBid(a),
      )
      if (auction) {
        pick = { token, balance: me.availableBalance, auction }
        break
      }
    }
    expect(pick).toBeDefined()
    const { token, balance, auction } = pick!
    const amount = minimumBid(auction)

    const res = await request(app)
      .post(`/api/s/${sandboxId}/auctions/${auction.id}/bids`)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount })
      .expect(201)
    const body = placeBidResponseSchema.parse(res.body)
    expect(body.auction.currentBid).toBe(amount)
    expect(body.balance.availableBalance).toBe(balance - amount)

    expect(events).toContainEqual(
      expect.objectContaining({ room: `sbx:${sandboxId}:global`, event: 'bid:placed' }),
    )

    const detail = auctionDetailSchema.parse(
      (
        await request(app)
          .get(`/api/s/${sandboxId}/auctions/${auction.id}`)
          .set('Authorization', `Bearer ${token}`)
          .expect(200)
      ).body,
    )
    expect(detail.bids[0]).toMatchObject({ amount, status: 'LEADING' })
  })

  it('returns a typed error code when a bid breaks the rules', async () => {
    const admin = personas[0]!
    const { token } = await signIn(sandboxId, admin.id)
    const [auction] = z
      .array(auctionSummarySchema)
      .parse(
        (
          await request(app)
            .get(`/api/s/${sandboxId}/auctions?view=live`)
            .set('Authorization', `Bearer ${token}`)
        ).body,
      )
    const res = await request(app)
      .post(`/api/s/${sandboxId}/auctions/${auction!.id}/bids`)
      .set('Authorization', `Bearer ${token}`)
      .send({ amount: 100 })
      .expect(403)
    expect(res.body.error.code).toBe('ADMIN_CANNOT_BID')
  })

  it('toggles favourites and filters by them', async () => {
    const { token } = await signIn(sandboxId, personas[2]!.id)
    const auth = { Authorization: `Bearer ${token}` }
    const [auction] = (
      await request(app).get(`/api/s/${sandboxId}/auctions?view=upcoming`).set(auth)
    ).body as AuctionSummary[]

    await request(app)
      .delete(`/api/s/${sandboxId}/auctions/${auction!.id}/favourite`)
      .set(auth)
      .expect(204)
    await request(app)
      .put(`/api/s/${sandboxId}/auctions/${auction!.id}/favourite`)
      .set(auth)
      .expect(204)
    await request(app)
      .put(`/api/s/${sandboxId}/auctions/${auction!.id}/favourite`)
      .set(auth)
      .expect(204)

    const favourites = (
      await request(app).get(`/api/s/${sandboxId}/auctions?view=favourites`).set(auth)
    ).body as AuctionSummary[]
    expect(favourites.find((a) => a.id === auction!.id)?.isFavourite).toBe(true)
  })
})
