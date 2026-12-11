import { bidIncrement, minimumBid } from '@auction-house/shared'
import { describe, expect, it } from 'vitest'
import { generateSandboxData, type SeedData } from './generate'

const NOW = new Date('2026-03-14T15:00:00.000Z')
const MINUTE = 60_000
const sandboxId = 'sbx_test'

const demo = (seed = 42, now = NOW) => generateSandboxData({ sandboxId, kind: 'DEMO', now, seed })

/** Every row in every table, for checks that apply across the board. */
const allRows = (data: SeedData) =>
  Object.values(data).flat() as { sandboxId: string; createdAt: Date }[]

describe('generateSandboxData: BLANK', () => {
  it('contains only a single admin with no balance', () => {
    const data = generateSandboxData({ sandboxId, kind: 'BLANK', now: NOW, seed: 1 })
    expect(data.users).toHaveLength(1)
    expect(data.users[0]).toMatchObject({ role: 'ADMIN', availableBalance: 0, heldBalance: 0 })
    const otherRows = Object.entries(data).filter(([table]) => table !== 'users')
    for (const [, rows] of otherRows) expect(rows).toHaveLength(0)
  })
})

describe('generateSandboxData: DEMO', () => {
  // Several seeds, so the invariants are not true by luck for one particular history.
  const seeds = [1, 42, 1337, 2024, 99999]

  it.each(seeds)(
    'stamps every row with the sandbox id and never dates a row after now (seed %i)',
    (seed) => {
      for (const row of allRows(demo(seed))) {
        expect(row.sandboxId).toBe(sandboxId)
        expect(row.createdAt.getTime()).toBeLessThanOrEqual(NOW.getTime())
      }
    },
  )

  it.each(seeds)('gives each auction a status consistent with its times (seed %i)', (seed) => {
    for (const a of demo(seed).auctions) {
      expect(a.startsAt.getTime()).toBeLessThan(a.endsAt.getTime())
      const expected = a.startsAt > NOW ? 'UPCOMING' : a.endsAt > NOW ? 'LIVE' : 'ENDED'
      expect(a.status).toBe(expected)
    }
  })

  it('has the mix of auctions the demo needs', () => {
    const { auctions } = demo()
    const live = auctions.filter((a) => a.status === 'LIVE')
    const endingSoon = live.filter((a) => a.endsAt.getTime() - NOW.getTime() <= 15 * MINUTE)
    expect(live.length).toBeGreaterThanOrEqual(5)
    expect(endingSoon.length).toBeGreaterThanOrEqual(2)
    expect(auctions.filter((a) => a.status === 'UPCOMING').length).toBeGreaterThanOrEqual(3)
    expect(auctions.filter((a) => a.resolution === 'SOLD').length).toBeGreaterThanOrEqual(3)
    expect(auctions.filter((a) => a.resolution === 'UNSOLD').length).toBeGreaterThanOrEqual(1)
    expect(live.filter((a) => a.bidCount > 0).length).toBeGreaterThanOrEqual(4)
  })

  it.each(seeds)('keeps every balance equal to its ledger (seed %i)', (seed) => {
    const data = demo(seed)
    for (const user of data.users) {
      const entries = data.ledgerEntries.filter((e) => e.userId === user.id)
      const sum = (type: string) =>
        entries.filter((e) => e.type === type).reduce((total, e) => total + e.amount, 0)

      expect(user.availableBalance).toBe(
        sum('GRANT') + sum('ADJUST') - sum('HOLD') + sum('RELEASE'),
      )
      expect(user.heldBalance).toBe(sum('HOLD') - sum('RELEASE') - sum('CAPTURE'))
      expect(user.availableBalance).toBeGreaterThanOrEqual(0)
      expect(user.heldBalance).toBeGreaterThanOrEqual(0)

      // Held funds are exactly the user's currently leading bids.
      const leading = data.bids.filter((b) => b.userId === user.id && b.status === 'LEADING')
      expect(user.heldBalance).toBe(leading.reduce((total, b) => total + b.amount, 0))
    }
  })

  it.each(seeds)(
    'follows the bidding rule: at least the minimum, never more than was available (seed %i)',
    (seed) => {
      const data = demo(seed)
      // Replay the ledger and record, for every HOLD, the balance the bidder had just before it.
      const available = new Map<string, number>()
      const holds: { amount: number; availableBefore: number }[] = []
      const ordered = [...data.ledgerEntries].sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      )
      for (const entry of ordered) {
        const before = available.get(entry.userId) ?? 0
        if (entry.type === 'HOLD') holds.push({ amount: entry.amount, availableBefore: before })
        const delta =
          { GRANT: entry.amount, RELEASE: entry.amount, HOLD: -entry.amount }[
            entry.type as string
          ] ?? 0
        available.set(entry.userId, before + delta)
      }
      expect(holds.length).toBe(data.bids.length)
      for (const hold of holds) expect(hold.amount).toBeLessThanOrEqual(hold.availableBefore)

      for (const auction of data.auctions) {
        const bids = data.bids
          .filter((b) => b.auctionId === auction.id)
          .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        let current: number | null = null
        for (const bid of bids) {
          expect(bid.amount).toBeGreaterThanOrEqual(
            minimumBid({ currentBid: current, startingBid: auction.startingBid }),
          )
          current = bid.amount
        }
        // Prices stay in a believable range around the item's value (the last-call bid that keeps
        // personas from leading live lots can go one step past it).
        const cap = auction.marketValue * 1.25
        expect(current ?? 0).toBeLessThanOrEqual(cap + bidIncrement(cap))
      }
    },
  )

  it.each(seeds)('keeps bid sequences and auction summaries consistent (seed %i)', (seed) => {
    const data = demo(seed)
    for (const auction of data.auctions) {
      const bids = data.bids
        .filter((b) => b.auctionId === auction.id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())

      expect(auction.bidCount).toBe(bids.length)
      expect(auction.status === 'UPCOMING' && bids.length > 0).toBe(false)

      const latestAllowed = Math.min(auction.endsAt.getTime(), NOW.getTime())
      for (const bid of bids) {
        expect(bid.amount).toBeGreaterThanOrEqual(auction.startingBid)
        expect(bid.createdAt.getTime()).toBeGreaterThanOrEqual(auction.startsAt.getTime())
        expect(bid.createdAt.getTime()).toBeLessThanOrEqual(latestAllowed)
      }
      // Each bid beats the previous one and comes from a different bidder.
      for (const [previous, bid] of bids.slice(1).map((b, i) => [bids[i]!, b] as const)) {
        expect(bid.amount).toBeGreaterThan(previous.amount)
        expect(bid.userId).not.toBe(previous.userId)
      }
      // Every bid but the last was outbid; the last one leads, won, or there are no bids.
      expect(bids.slice(0, -1).every((b) => b.status === 'OUTBID')).toBe(true)

      const last = bids.at(-1)
      const expectedLastStatus = { LIVE: 'LEADING', ENDED: 'WON', UPCOMING: undefined }[
        auction.status
      ]
      expect(last?.status).toBe(last ? expectedLastStatus : undefined)
      expect(auction.currentBid).toBe(last?.amount ?? null)
      expect(auction.currentLeaderId).toBe(last?.userId ?? null)

      const ended = auction.status === 'ENDED'
      expect(auction.resolution).toBe(ended ? (last ? 'SOLD' : 'UNSOLD') : null)
      expect(auction.winnerId).toBe(ended ? (last?.userId ?? null) : null)
    }
  })

  it('gives every persona a live lot of their own team to bid on (200 seeds)', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const data = demo(seed)
      const live = data.auctions.filter((a) => a.status === 'LIVE')
      const personas = data.users.filter((u) => u.role === 'USER' && !u.isBot)
      for (const person of personas) {
        const biddable = live.filter(
          (a) =>
            a.teamId === person.teamId &&
            a.currentLeaderId !== person.id &&
            person.availableBalance >= minimumBid(a),
        )
        expect(biddable.length, `seed ${seed}, ${person.displayName}`).toBeGreaterThan(0)
      }
    }
  })

  it('creates one order per sold auction, owned by the winner at the winning price', () => {
    const data = demo()
    const sold = data.auctions.filter((a) => a.resolution === 'SOLD')
    expect(data.orders).toHaveLength(sold.length)
    for (const auction of sold) {
      const order = data.orders.find((o) => o.auctionId === auction.id)
      expect(order).toMatchObject({ userId: auction.winnerId, amount: auction.currentBid })
    }
    // At least one recent win still needs a delivery choice.
    expect(data.orders.some((o) => o.deliveryMethod === null)).toBe(true)
  })

  it('leaves reviews waiting in the moderation queue, including a spam one', () => {
    const { reviews } = demo()
    expect(reviews.some((r) => r.status === 'APPROVED')).toBe(true)
    expect(reviews.filter((r) => r.status === 'PENDING').length).toBeGreaterThanOrEqual(2)
    expect(reviews.some((r) => r.body.includes('CREDITS'))).toBe(true)
  })

  it('posts team chat only from members of that team', () => {
    const data = demo()
    expect(data.chatMessages.some((m) => m.channel === 'GLOBAL')).toBe(true)
    for (const message of data.chatMessages.filter((m) => m.channel === 'TEAM')) {
      const author = data.users.find((u) => u.id === message.userId)
      expect(author?.teamId).toBe(message.teamId)
    }
  })

  it('is deterministic for a given seed and moment (ids aside)', () => {
    const strip = (data: SeedData) =>
      data.auctions.map((a) => [
        a.title,
        a.status,
        a.currentBid,
        a.bidCount,
        a.endsAt.toISOString(),
      ])
    expect(strip(demo(7))).toEqual(strip(demo(7)))
    expect(strip(demo(7))).not.toEqual(strip(demo(8)))
  })

  it('generates everything relative to now, with no hard-coded dates', () => {
    const shift = 400 * 24 * 60 * MINUTE
    const later = new Date(NOW.getTime() + shift)
    const a = demo(5, NOW).auctions
    const b = demo(5, later).auctions
    a.forEach((auction, i) => {
      expect(b[i]!.endsAt.getTime() - auction.endsAt.getTime()).toBe(shift)
      expect(b[i]!.status).toBe(auction.status)
    })
  })
})
