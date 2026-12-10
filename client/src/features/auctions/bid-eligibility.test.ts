import { describe, expect, it } from 'vitest'
import { bidEligibility } from './bid-eligibility'

const me = { id: 'u1', role: 'USER' as const, availableBalance: 500, heldBalance: 0 }
const live = { status: 'LIVE' as const, currentBid: 300, startingBid: 100, leader: null }

describe('bidEligibility', () => {
  it('allows a bid of the entire available balance when it beats the current bid', () => {
    expect(bidEligibility(live, me)).toEqual({ canBid: true, amount: 500 })
  })

  it.each([
    ['not live', { ...live, status: 'UPCOMING' as const }, me, 'not-live'],
    ['admin', live, { ...me, role: 'ADMIN' as const }, 'admin'],
    [
      'already leading',
      { ...live, leader: { id: 'u1', displayName: 'Me', avatarColor: 'sky' } },
      me,
      'leading',
    ],
    ['no balance', live, { ...me, availableBalance: 0, heldBalance: 500 }, 'no-balance'],
    ['equal to current bid', live, { ...me, availableBalance: 300 }, 'too-low'],
    [
      'below starting bid',
      { ...live, currentBid: null },
      { ...me, availableBalance: 99 },
      'too-low',
    ],
  ])('refuses when %s', (_label, auction, user, reason) => {
    const result = bidEligibility(auction, user)
    expect(result.canBid).toBe(false)
    expect(result).toMatchObject({ reason })
  })

  it('accepts exactly the starting bid when there are no bids yet', () => {
    expect(bidEligibility({ ...live, currentBid: null }, { ...me, availableBalance: 100 })).toEqual(
      {
        canBid: true,
        amount: 100,
      },
    )
  })
})
