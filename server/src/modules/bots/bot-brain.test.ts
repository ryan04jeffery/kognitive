import { describe, expect, it } from 'vitest'
import { botsNeedingTopUp, chooseBotBid, type AuctionState, type BotState } from './bot-brain'

const now = new Date('2026-12-10T12:00:00Z')
const inMinutes = (m: number) => new Date(now.getTime() + m * 60_000)
const bot = (id: string, availableBalance: number, heldBalance = 0): BotState => ({
  id,
  availableBalance,
  heldBalance,
})
const auction = (over: Partial<AuctionState> = {}): AuctionState => ({
  id: 'a1',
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
  it('bids the whole available balance (all-or-nothing)', () => {
    expect(chooseBotBid([bot('b1', 300)], [auction()], now, first)).toEqual({
      botId: 'b1',
      auctionId: 'a1',
      amount: 300,
    })
  })

  it('only bids when the balance beats the current price and the starting bid', () => {
    expect(chooseBotBid([bot('b1', 200)], [auction({ currentBid: 200 })], now, first)).toBeNull()
    expect(chooseBotBid([bot('b1', 40)], [auction()], now, first)).toBeNull()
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
