import type { ClientToServerEvents, ServerToClientEvents } from '@auction-house/shared'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { io as connect, type Socket } from 'socket.io-client'
import request from 'supertest'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createApp } from '../app'
import { createSession } from '../modules/auth/session.service'
import { createTestPrisma } from '../test/db'
import { createScenario, type Scenario } from '../test/fixtures'
import { createSocketBus } from './bus'
import { attachSocketServer } from './socket'

/**
 * End-to-end room isolation over real sockets: a full server on a random port, real clients.
 * Proves team messages reach only that team, and nothing crosses between sandboxes.
 */

type Client = Socket<ServerToClientEvents, ClientToServerEvents>

const prisma = createTestPrisma()
const httpServer: Server = createServer()
const io = attachSocketServer(httpServer, prisma)
const app = createApp({ prisma, bus: createSocketBus(io) })
httpServer.on('request', app)

let baseUrl: string
let sandboxA: Scenario
let sandboxB: Scenario
const clients: Client[] = []

beforeAll(async () => {
  await new Promise<void>((resolve) => httpServer.listen(0, resolve))
  baseUrl = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`
  ;[sandboxA, sandboxB] = [await createScenario(prisma), await createScenario(prisma)]
})

afterAll(async () => {
  clients.forEach((c) => c.disconnect())
  io.close()
  await new Promise((resolve) => httpServer.close(resolve))
  await sandboxA.cleanup()
  await sandboxB.cleanup()
  await prisma.$disconnect()
})

async function join(s: Scenario, userId: string) {
  const { token } = await createSession(s.db, userId)
  const client: Client = connect(baseUrl, {
    path: '/socket.io',
    auth: { sandboxId: s.sandboxId, token },
    transports: ['websocket'],
    forceNew: true,
  })
  clients.push(client)
  await new Promise<void>((resolve, reject) => {
    client.once('connect', () => resolve())
    client.once('connect_error', reject)
  })
  const received: { event: string; payload: unknown }[] = []
  client.onAny((event: string, payload: unknown) => received.push({ event, payload }))
  return { client, token, received }
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 300))
const bodies = (received: { event: string; payload: unknown }[]) =>
  received
    .filter((r) => r.event === 'chat:message')
    .map((r) => (r.payload as { body: string }).body)

describe('socket rooms', () => {
  it('delivers team chat only to that team and global chat only within the sandbox', async () => {
    const [red, blue] = [await sandboxA.team('Red'), await sandboxA.team('Blue')]
    const alice = await join(sandboxA, (await sandboxA.bidder(0, 'Alice', red.id)).id)
    const ana = await join(sandboxA, (await sandboxA.bidder(0, 'Ana', red.id)).id)
    const bruno = await join(sandboxA, (await sandboxA.bidder(0, 'Bruno', blue.id)).id)
    const outsider = await join(sandboxB, (await sandboxB.bidder(0, 'Outsider')).id)

    const send = (token: string, channel: string, body: string) =>
      request(app)
        .post(`/api/s/${sandboxA.sandboxId}/chat/${channel}`)
        .set('Authorization', `Bearer ${token}`)
        .send({ body })
        .expect(201)

    await send(alice.token, 'team', 'red only')
    await send(bruno.token, 'global', 'hello sandbox A')
    await settle()

    expect(bodies(alice.received)).toEqual(['red only', 'hello sandbox A'])
    expect(bodies(ana.received)).toEqual(['red only', 'hello sandbox A'])
    expect(bodies(bruno.received)).toEqual(['hello sandbox A'])
    expect(bodies(outsider.received)).toEqual([])
  })

  it('broadcasts announcements to the sandbox only', async () => {
    const insider = await join(sandboxA, (await sandboxA.bidder(0)).id)
    const outsider = await join(sandboxB, (await sandboxB.bidder(0)).id)
    const { token } = await createSession(sandboxA.db, sandboxA.admin.id)

    await request(app)
      .post(`/api/s/${sandboxA.sandboxId}/announcements`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Hi', body: 'Sandbox A only' })
      .expect(201)
    await settle()

    expect(insider.received.map((r) => r.event)).toContain('announcement')
    expect(outsider.received.map((r) => r.event)).not.toContain('announcement')
  })

  it('refuses connections with a missing, invalid or foreign token', async () => {
    const attempt = (auth: object) =>
      new Promise<string>((resolve) => {
        const client: Client = connect(baseUrl, {
          path: '/socket.io',
          auth,
          transports: ['websocket'],
          forceNew: true,
        })
        clients.push(client)
        client.once('connect', () => resolve('connected'))
        client.once('connect_error', (err) => resolve(err.message))
      })
    const { token: tokenForB } = await createSession(sandboxB.db, (await sandboxB.bidder(0)).id)

    expect(await attempt({})).toBe('unauthorized')
    expect(await attempt({ sandboxId: sandboxA.sandboxId, token: 'nope' })).toBe('unauthorized')
    expect(await attempt({ sandboxId: sandboxA.sandboxId, token: tokenForB })).toBe('unauthorized')
  })

  it('moves open connections to the new team room when an admin changes a team', async () => {
    const [red, blue] = [await sandboxA.team('Movers Red'), await sandboxA.team('Movers Blue')]
    const mover = await sandboxA.bidder(0, 'Mover', red.id)
    const moverSocket = await join(sandboxA, mover.id)
    const redMate = await join(sandboxA, (await sandboxA.bidder(0, 'Red mate', red.id)).id)
    const blueMate = await join(sandboxA, (await sandboxA.bidder(0, 'Blue mate', blue.id)).id)
    const { token: adminToken } = await createSession(sandboxA.db, sandboxA.admin.id)

    const moved = await request(app)
      .patch(`/api/s/${sandboxA.sandboxId}/admin/users/${mover.id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ teamId: blue.id })
    expect(moved.status).toBe(200)
    await settle()
    expect(moverSocket.received.map((r) => r.event)).toContain('profile:updated')

    const send = (token: string, body: string) =>
      request(app)
        .post(`/api/s/${sandboxA.sandboxId}/chat/team`)
        .set('Authorization', `Bearer ${token}`)
        .send({ body })
    expect((await send(redMate.token, 'red only')).status).toBe(201)
    expect((await send(blueMate.token, 'blue only')).status).toBe(201)
    await settle()

    // Without reconnecting, the mover now hears Blue and no longer hears Red.
    expect(bodies(moverSocket.received)).toEqual(['blue only'])
  })
})
