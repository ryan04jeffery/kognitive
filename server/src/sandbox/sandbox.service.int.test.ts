import { afterAll, describe, expect, it } from 'vitest'
import { createTestPrisma } from '../test/db'
import { createSandbox, deleteSandbox, getSandbox, touchSandbox } from './sandbox.service'
import { generateSandboxData } from './seed/generate'

const prisma = createTestPrisma()
const created: string[] = []
const track = <T extends { id: string }>(sandbox: T) => {
  created.push(sandbox.id)
  return sandbox
}

afterAll(async () => {
  for (const id of created) await deleteSandbox(prisma, id)
  await prisma.$disconnect()
})

describe('sandbox service', () => {
  it('creates a blank sandbox with only an admin account', async () => {
    const sandbox = track(await createSandbox(prisma, { kind: 'BLANK' }))
    const users = await prisma.user.findMany({ where: { sandboxId: sandbox.id } })
    expect(users).toHaveLength(1)
    expect(users[0]!.role).toBe('ADMIN')
    expect(await prisma.auction.count({ where: { sandboxId: sandbox.id } })).toBe(0)
  })

  it('persists exactly the generated demo data', async () => {
    const now = new Date()
    const sandbox = track(await createSandbox(prisma, { kind: 'DEMO', now, seed: 11 }))
    const expected = generateSandboxData({ sandboxId: sandbox.id, kind: 'DEMO', now, seed: 11 })

    const where = { sandboxId: sandbox.id }
    expect(await prisma.user.count({ where })).toBe(expected.users.length)
    expect(await prisma.auction.count({ where })).toBe(expected.auctions.length)
    expect(await prisma.bid.count({ where })).toBe(expected.bids.length)
    expect(await prisma.ledgerEntry.count({ where })).toBe(expected.ledgerEntries.length)
    expect(await prisma.chatMessage.count({ where })).toBe(expected.chatMessages.length)

    const titles = (await prisma.auction.findMany({ where, orderBy: { endsAt: 'asc' } })).map(
      (a) => a.title,
    )
    expect(titles).toEqual(
      [...expected.auctions]
        .sort((x, y) => x.endsAt.getTime() - y.endsAt.getTime())
        .map((a) => a.title),
    )
    expect(sandbox.seed).toBe(11)
  })

  it('records activity with touchSandbox', async () => {
    const sandbox = track(await createSandbox(prisma, { kind: 'BLANK' }))
    const later = new Date(sandbox.lastActiveAt.getTime() + 60_000)
    await touchSandbox(prisma, sandbox.id, later)
    expect((await getSandbox(prisma, sandbox.id))?.lastActiveAt.getTime()).toBe(later.getTime())
  })
})
