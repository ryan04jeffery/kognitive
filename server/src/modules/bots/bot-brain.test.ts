import { describe, expect, it } from 'vitest'
import { minimumBid } from '@auction-house/shared'
import {
  botsNeedingTopUp,
  chooseBotBid,
  MAX_VALUE_MULTIPLE,
  type AuctionState,
  type BotState,
} from './bot-brain'

/** Small seeded PRNG so the property-style test is repeatable. */
function mulberry(seed: number) {
  let a = seed + 1
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const now = new Date('2026-12-10T12:00:00Z')
const inMinutes = (m: number) => new Date(now.getTime() + m * 60_000)
const bot = (
  id: string,
  availableBalance: number,
  heldBalance = 0,
  teamId: string | null = 't1',
): BotState => ({
  id,
  teamId,
  availableBalance,
  heldBalance,
})
const auction = (over: Partial<AuctionState> = {}): AuctionState => ({
  id: 'a1',
  teamId: 't1',
  title: 'Lamp',
  marketValue: 400,
  startingBid: 50,
  currentBid: null,
  currentLeaderId: null,
  endsAt: inMinutes(10),
  ...over,
})
const first = () => 0

describe('chooseBotBid', () => {
  it('only bids on its own team’s auctions', () => {
    const bots = [bot('outsider', 500, 0, 't2'), bot('loner', 500, 0, null)]
    expect(chooseBotBid(bots, [auction()], now, first)).toBeNull()
    const choice = chooseBotBid([...bots, bot('member', 500)], [auction()], now, first)
    expect(choice?.botId).toBe('member')
  })

  it('bids at least the minimum and never more than it has or the item is worth to it', () => {
    for (let i = 0; i < 200; i++) {
      const random = mulberry(i)
      const current = 50 + Math.floor(random() * 400)
      const choice = chooseBotBid([bot('b1', 350)], [auction({ currentBid: current })], now, random)
      if (!choice) continue
      expect(choice.amount).toBeGreaterThanOrEqual(
        minimumBid({ currentBid: current, startingBid: 50 }),
      )
      expect(choice.amount).toBeLessThanOrEqual(350)
      expect(choice.amount).toBeLessThanOrEqual(400 * MAX_VALUE_MULTIPLE)
    }
  })

  it('opens at the starting bid when it doesn’t jump', () => {
    const noJump = [0, 0.99, 0.99] // pick, worth, no jump
    const random = () => noJump.shift() ?? 0
    expect(chooseBotBid([bot('b1', 300)], [auction()], now, random)).toEqual({
      botId: 'b1',
      auctionId: 'a1',
      amount: 50,
    })
  })

  it('skips auctions it can’t afford or that have gone past the item’s value', () => {
    expect(chooseBotBid([bot('b1', 200)], [auction({ currentBid: 200 })], now, first)).toBeNull()
    expect(chooseBotBid([bot('b1', 40)], [auction()], now, first)).toBeNull()
    expect(chooseBotBid([bot('b1', 5000)], [auction({ currentBid: 500 })], now, first)).toBeNull()
  })

  it('never outbids itself or bids in the last seconds', () => {
    expect(
      chooseBotBid(
        [bot('b1', 500)],
        [auction({ currentBid: 100, currentLeaderId: 'b1' })],
        now,
        first,
      ),
    ).toBeNull()
    expect(
      chooseBotBid(
        [bot('b1', 300)],
        [auction({ endsAt: new Date(now.getTime() + 3_000) })],
        now,
        first,
      ),
    ).toBeNull()
  })

  it('prefers auctions that end sooner', () => {
    const soon = auction({ id: 'soon', endsAt: inMinutes(2) })
    const later = auction({ id: 'later', endsAt: inMinutes(600) })
    const picks = { soon: 0, later: 0 }
    for (let i = 0; i < 1000; i++) {
      const choice = chooseBotBid([bot('b1', 300)], [later, soon], now, () => i / 1000)
      picks[choice!.auctionId as 'soon' | 'later']++
    }
    expect(picks.soon).toBeGreaterThan(picks.later * 10)
  })
})

describe('botsNeedingTopUp', () => {
  it('gives an allowance to bots that cannot bid, up to a wealth cap', () => {
    const bots = [bot('broke', 20), bot('leading', 0, 500), bot('fine', 300), bot('rich', 0, 1200)]
    expect(botsNeedingTopUp(bots).map((b) => b.id)).toEqual(['broke', 'leading'])
  })
})
