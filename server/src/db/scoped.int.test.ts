import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createSandbox, deleteSandbox } from '../sandbox/sandbox.service'
import { createTestPrisma } from '../test/db'
import { scopeToSandbox, SandboxScopeError, TENANT_MODELS, type ScopedDb } from './scoped'

/**
 * Proves that the scoped client cannot read or write outside its own sandbox, and that MySQL's
 * composite foreign keys reject cross-sandbox references even if the data layer were bypassed.
 *
 * Two fully seeded demo sandboxes, A and B, are created; every check is made from A's point of
 * view against B's real rows.
 */

const prisma = createTestPrisma()
let a: ScopedDb
let sandboxA: string
let sandboxB: string

type Delegate = {
  findMany(args?: object): Promise<{ id: string; sandboxId: string }[]>
  count(args?: object): Promise<number>
}
const delegate = (client: unknown, model: string) =>
  (client as Record<string, Delegate>)[model.charAt(0).toLowerCase() + model.slice(1)]!

/** Some row belonging to sandbox B, fetched with the base client. */
async function rowOfB<M extends 'auction' | 'user' | 'team'>(model: M) {
  const row = await delegate(prisma, model).findMany({ where: { sandboxId: sandboxB }, take: 1 })
  return row[0]!
}

beforeAll(async () => {
  const now = new Date()
  sandboxA = (await createSandbox(prisma, { kind: 'DEMO', now, seed: 1 })).id
  sandboxB = (await createSandbox(prisma, { kind: 'DEMO', now, seed: 2 })).id
  a = scopeToSandbox(prisma, sandboxA)
})

afterAll(async () => {
  await deleteSandbox(prisma, sandboxA)
  await deleteSandbox(prisma, sandboxB)
  await prisma.$disconnect()
})

describe('scoped reads', () => {
  it.each(TENANT_MODELS)('%s: findMany and count only see the scoped sandbox', async (model) => {
    const rows = await delegate(a, model).findMany()
    expect(rows.every((r) => r.sandboxId === sandboxA)).toBe(true)

    const expected = await delegate(prisma, model).count({ where: { sandboxId: sandboxA } })
    expect(rows).toHaveLength(expected)
    expect(await delegate(a, model).count()).toBe(expected)
  })

  it('cannot find a row of another sandbox by its id', async () => {
    const auction = await rowOfB('auction')
    expect(await a.auction.findUnique({ where: { id: auction.id } })).toBeNull()
    expect(await a.auction.findFirst({ where: { id: auction.id } })).toBeNull()
    await expect(a.auction.findUniqueOrThrow({ where: { id: auction.id } })).rejects.toThrow(
      /No record/i,
    )
  })

  it('cannot widen a filter to another sandbox', async () => {
    await expect(a.auction.findMany({ where: { sandboxId: sandboxB } })).rejects.toThrow(
      SandboxScopeError,
    )
    await expect(
      a.auction.findUnique({ where: { sandboxId_id: { sandboxId: sandboxB, id: 'x' } } }),
    ).rejects.toThrow(SandboxScopeError)
  })

  it('cannot reach the other sandbox through OR conditions', async () => {
    const auction = await rowOfB('auction')
    const rows = await a.auction.findMany({
      where: { OR: [{ id: auction.id }, { title: { not: '' } }] },
    })
    expect(rows.some((r) => r.id === auction.id)).toBe(false)
  })

  it('stays scoped inside interactive transactions', async () => {
    const rows = await a.$transaction((tx) => tx.auction.findMany())
    expect(rows.length).toBeGreaterThan(0)
    expect(rows.every((r) => r.sandboxId === sandboxA)).toBe(true)
  })

  it('cannot touch the Sandbox table at all', async () => {
    const raw = a as unknown as { sandbox: { findMany(): Promise<unknown> } }
    await expect(raw.sandbox.findMany()).rejects.toThrow(SandboxScopeError)
  })
})

describe('scoped writes', () => {
  it('cannot update or delete another sandbox’s row by id', async () => {
    const auction = await rowOfB('auction')
    await expect(
      a.auction.update({ where: { id: auction.id }, data: { title: 'hijacked' } }),
    ).rejects.toThrow(/not found|No record/i)
    await expect(a.auction.delete({ where: { id: auction.id } })).rejects.toThrow(
      /not found|No record/i,
    )

    const after = await prisma.auction.findUniqueOrThrow({ where: { id: auction.id } })
    expect(after.title).not.toBe('hijacked')
  })

  it('bulk updates and deletes cannot affect another sandbox', async () => {
    const auction = await rowOfB('auction')
    expect(
      (await a.auction.updateMany({ where: { id: auction.id }, data: { title: 'x' } })).count,
    ).toBe(0)
    expect((await a.auction.deleteMany({ where: { id: auction.id } })).count).toBe(0)
    expect(await prisma.auction.count({ where: { id: auction.id } })).toBe(1)
  })

  it('stamps creates with its own sandbox and refuses to create in another', async () => {
    const team = await a.team.create({
      data: { sandboxId: a.$sandboxId, name: 'Scoped Team', color: 'rose' },
    })
    expect(team.sandboxId).toBe(sandboxA)

    await expect(
      a.team.create({ data: { sandboxId: sandboxB, name: 'Smuggled', color: 'rose' } }),
    ).rejects.toThrow(SandboxScopeError)
    await expect(
      a.team.createMany({ data: [{ sandboxId: sandboxB, name: 'Smuggled', color: 'rose' }] }),
    ).rejects.toThrow(SandboxScopeError)
    expect(await prisma.team.count({ where: { name: 'Smuggled' } })).toBe(0)
  })

  it('cannot move a row into another sandbox', async () => {
    const team = await a.team.findFirstOrThrow()
    await expect(
      a.team.update({ where: { id: team.id }, data: { sandboxId: sandboxB } }),
    ).rejects.toThrow(SandboxScopeError)
  })

  it('accepts optional references within the same sandbox', async () => {
    const user = await a.user.findFirstOrThrow({ where: { role: 'USER' } })
    const ownTeam = await a.team.findFirstOrThrow()
    await expect(
      a.user.update({ where: { id: user.id }, data: { teamId: ownTeam.id } }),
    ).resolves.toMatchObject({ teamId: ownTeam.id })
  })
})

describe('database-level isolation (composite foreign keys)', () => {
  it('MySQL rejects a bid that points at another sandbox’s auction, even via the base client', async () => {
    const foreignAuction = await rowOfB('auction')
    const ownUser = await a.user.findFirstOrThrow({ where: { role: 'USER' } })

    await expect(
      prisma.bid.create({
        data: { sandboxId: sandboxA, auctionId: foreignAuction.id, userId: ownUser.id, amount: 1 },
      }),
    ).rejects.toThrow(/foreign key/i)
  })

  it('MySQL triggers reject optional references into another sandbox, even via the base client', async () => {
    const user = await a.user.findFirstOrThrow({ where: { role: 'USER' } })
    const auction = await a.auction.findFirstOrThrow()
    const foreignTeam = await rowOfB('team')
    const foreignUser = await rowOfB('user')
    const foreignAuction = await rowOfB('auction')

    await expect(
      a.user.update({ where: { id: user.id }, data: { teamId: foreignTeam.id } }),
    ).rejects.toThrow(/cross-sandbox reference: User.teamId/)
    await expect(
      prisma.auction.update({
        where: { id: auction.id },
        data: { currentLeaderId: foreignUser.id },
      }),
    ).rejects.toThrow(/cross-sandbox reference: Auction.currentLeaderId/)
    await expect(
      prisma.auction.update({ where: { id: auction.id }, data: { winnerId: foreignUser.id } }),
    ).rejects.toThrow(/cross-sandbox reference: Auction.winnerId/)
    await expect(
      prisma.ledgerEntry.create({
        data: {
          sandboxId: sandboxA,
          userId: user.id,
          auctionId: foreignAuction.id,
          type: 'GRANT',
          amount: 1,
        },
      }),
    ).rejects.toThrow(/cross-sandbox reference: LedgerEntry.auctionId/)
    await expect(
      prisma.chatMessage.create({
        data: {
          sandboxId: sandboxA,
          channel: 'TEAM',
          teamId: foreignTeam.id,
          userId: user.id,
          body: 'hi',
        },
      }),
    ).rejects.toThrow(/cross-sandbox reference: ChatMessage.teamId/)
  })

  it('MySQL rejects a chat message authored by a user of another sandbox', async () => {
    const foreignUser = await rowOfB('user')
    await expect(
      prisma.chatMessage.create({
        data: { sandboxId: sandboxA, channel: 'GLOBAL', userId: foreignUser.id, body: 'hi' },
      }),
    ).rejects.toThrow(/foreign key/i)
  })
})

describe('sandbox deletion', () => {
  it('removes every tenant row of that sandbox and nothing else', async () => {
    const victim = (await createSandbox(prisma, { kind: 'DEMO', seed: 3 })).id
    const countsB = async () =>
      Promise.all(
        TENANT_MODELS.map((m) => delegate(prisma, m).count({ where: { sandboxId: sandboxB } })),
      )

    const before = await countsB()
    expect(await prisma.auction.count({ where: { sandboxId: victim } })).toBeGreaterThan(0)

    await deleteSandbox(prisma, victim)

    for (const model of TENANT_MODELS) {
      expect(await delegate(prisma, model).count({ where: { sandboxId: victim } })).toBe(0)
    }
    expect(await countsB()).toEqual(before)
  })
})
