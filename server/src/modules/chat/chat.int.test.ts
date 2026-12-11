import { chatMessageSchema, chatPageSchema, type ChatMessage } from '@auction-house/shared'
import request from 'supertest'
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../../app'
import { createRecordingBus } from '../../realtime/bus'
import { createTestPrisma } from '../../test/db'
import { createScenario, type Scenario } from '../../test/fixtures'
import { createSession } from '../auth/session.service'

const prisma = createTestPrisma()
afterAll(() => prisma.$disconnect())

let s: Scenario
let recorder: ReturnType<typeof createRecordingBus>
let app: ReturnType<typeof createApp>

beforeEach(async () => {
  s = await createScenario(prisma)
  recorder = createRecordingBus()
  app = createApp({ prisma, bus: recorder.bus })
})
afterEach(() => s.cleanup())

const tokenFor = async (userId: string) => (await createSession(s.db, userId)).token
const url = (path: string) => `/api/s/${s.sandboxId}${path}`
const post = async (token: string, channel: string, body: object) =>
  request(app)
    .post(url(`/chat/${channel}`))
    .set('Authorization', `Bearer ${token}`)
    .send(body)

describe('chat', () => {
  it('posts to the global channel and broadcasts to the whole sandbox', async () => {
    const alice = await s.bidder(0, 'Alice')
    const res = await post(await tokenFor(alice.id), 'global', { body: '  hello everyone  ' })

    expect(res.status).toBe(201)
    const message = chatMessageSchema.parse(res.body)
    expect(message).toMatchObject({ channel: 'global', teamId: null, body: 'hello everyone' })
    expect(message.author).toMatchObject({ id: alice.id, displayName: 'Alice', role: 'USER' })
    expect(recorder.events).toEqual([
      { room: `sbx:${s.sandboxId}:global`, event: 'chat:message', payload: message },
    ])
  })

  it('posts team messages to the team room only, and keeps team histories separate', async () => {
    const [red, blue] = [await s.team('Red'), await s.team('Blue')]
    const alice = await s.bidder(0, 'Alice', red.id)
    const bruno = await s.bidder(0, 'Bruno', blue.id)
    const [aliceToken, brunoToken] = [await tokenFor(alice.id), await tokenFor(bruno.id)]

    await post(aliceToken, 'team', { body: 'red team plan' }).then((r) =>
      expect(r.status).toBe(201),
    )
    await post(brunoToken, 'team', { body: 'blue team plan' }).then((r) =>
      expect(r.status).toBe(201),
    )

    expect(recorder.events.map((e) => e.room)).toEqual([
      `sbx:${s.sandboxId}:team:${red.id}`,
      `sbx:${s.sandboxId}:team:${blue.id}`,
    ])

    const history = async (token: string) =>
      chatPageSchema
        .parse(
          (await request(app).get(url('/chat/team')).set('Authorization', `Bearer ${token}`)).body,
        )
        .messages.map((m) => m.body)
    expect(await history(aliceToken)).toEqual(['red team plan'])
    expect(await history(brunoToken)).toEqual(['blue team plan'])
  })

  it('refuses team chat for users without a team', async () => {
    const loner = await s.bidder(0, 'Loner', null)
    const res = await post(await tokenFor(loner.id), 'team', { body: 'hello?' })
    expect(res.status).toBe(403)
    expect(res.body.error.code).toBe('NO_TEAM')
  })

  it.each([
    ['empty', { body: '   ' }],
    ['too long', { body: 'x'.repeat(501) }],
    ['missing', {}],
  ])('rejects %s messages', async (_label, payload) => {
    const alice = await s.bidder(0)
    const res = await post(await tokenFor(alice.id), 'global', payload)
    expect(res.status).toBe(400)
    expect(res.body.error.code).toBe('VALIDATION_ERROR')
    expect(await s.db.chatMessage.count()).toBe(0)
  })

  it('rate-limits bursts from one user', async () => {
    const token = await tokenFor((await s.bidder(0)).id)
    const statuses: number[] = []
    for (let i = 0; i < 7; i++)
      statuses.push((await post(token, 'global', { body: `msg ${i}` })).status)
    expect(statuses).toEqual([201, 201, 201, 201, 201, 429, 429])
    expect(await s.db.chatMessage.count()).toBe(5)
  })

  it('pages back through history without gaps or repeats', async () => {
    const alice = await s.bidder(0)
    // 120 messages, several sharing a timestamp, to exercise the (createdAt, id) cursor.
    const base = Date.now() - 60_000
    await s.db.chatMessage.createMany({
      data: Array.from({ length: 120 }, (_, i) => ({
        sandboxId: s.sandboxId,
        channel: 'GLOBAL' as const,
        userId: alice.id,
        body: `m${String(i).padStart(3, '0')}`,
        createdAt: new Date(base + Math.floor(i / 3) * 1000),
      })),
    })
    const token = await tokenFor(alice.id)

    const seen: ChatMessage[] = []
    let cursor: string | null = null
    let pages = 0
    do {
      const query: string = cursor ? `?before=${cursor}` : ''
      const page = chatPageSchema.parse(
        (
          await request(app)
            .get(url(`/chat/global${query}`))
            .set('Authorization', `Bearer ${token}`)
        ).body,
      )
      seen.unshift(...page.messages)
      cursor = page.nextCursor
      pages++
    } while (cursor)

    expect(pages).toBe(3)
    expect(seen.map((m) => m.body)).toEqual(
      Array.from({ length: 120 }, (_, i) => `m${String(i).padStart(3, '0')}`),
    )
  })
})

describe('announcements', () => {
  it('lets admins broadcast announcements to the whole sandbox', async () => {
    const res = await request(app)
      .post(url('/announcements'))
      .set('Authorization', `Bearer ${await tokenFor(s.admin.id)}`)
      .send({ title: 'Heads up', body: 'New items at 6pm' })

    expect(res.status).toBe(201)
    expect(recorder.events).toEqual([
      { room: `sbx:${s.sandboxId}:global`, event: 'announcement', payload: res.body },
    ])

    const alice = await s.bidder(0)
    const list = await request(app)
      .get(url('/announcements'))
      .set('Authorization', `Bearer ${await tokenFor(alice.id)}`)
      .expect(200)
    expect(list.body[0]).toMatchObject({ title: 'Heads up', body: 'New items at 6pm' })
  })

  it('does not let bidders send announcements', async () => {
    const alice = await s.bidder(0)
    const res = await request(app)
      .post(url('/announcements'))
      .set('Authorization', `Bearer ${await tokenFor(alice.id)}`)
      .send({ title: 'Free credits', body: 'not really' })
    expect(res.status).toBe(403)
    expect(recorder.events).toEqual([])
    expect(await s.db.announcement.count()).toBe(0)
  })
})
