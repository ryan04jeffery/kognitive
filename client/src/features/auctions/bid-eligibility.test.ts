import { describe, expect, it } from 'vitest'
import { bidEligibility } from './bid-eligibility'

const red = { id: 't1', name: 'Red', color: 'rose' }
const me = { id: 'u1', role: 'USER' as const, team: red, availableBalance: 500, heldBalance: 0 }
const live = {
  status: 'LIVE' as const,
  currentBid: 300,
  startingBid: 100,
  leader: null,
  team: red,
}

describe('bidEligibility', () => {
  it('offers the range from the minimum bid up to the available balance', () => {
    expect(bidEligibility(live, me)).toEqual({ canBid: true, minimum: 310, maximum: 500 })
  })

  it('starts the range at the starting bid when there are no bids yet', () => {
    expect(bidEligibility({ ...live, currentBid: null }, { ...me, availableBalance: 100 })).toEqual(
      { canBid: true, minimum: 100, maximum: 100 },
    )
  })

  it.each([
    ['not live', { ...live, status: 'UPCOMING' as const }, me, 'not-live'],
    ['admin', live, { ...me, role: 'ADMIN' as const }, 'admin'],
    [
      'in another team',
      live,
      { ...me, team: { id: 't2', name: 'Blue', color: 'sky' } },
      'other-team',
    ],
    ['in no team', live, { ...me, team: null }, 'other-team'],
    [
      'already leading',
      { ...live, leader: { id: 'u1', displayName: 'Me', avatarColor: 'sky' } },
      me,
      'leading',
    ],
    ['short of the minimum', live, { ...me, availableBalance: 309 }, 'too-low'],
    ['everything is held', live, { ...me, availableBalance: 0, heldBalance: 500 }, 'too-low'],
  ])('refuses when %s', (_label, auction, user, reason) => {
    const result = bidEligibility(auction, user)
    expect(result.canBid).toBe(false)
    expect(result).toMatchObject({ reason })
  })
})
