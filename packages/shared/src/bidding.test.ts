import { describe, expect, it } from 'vitest'
import { bidIncrement, minimumBid } from './bidding'

describe('bidding rule', () => {
  it('opens at the starting bid', () => {
    expect(minimumBid({ currentBid: null, startingBid: 120 })).toBe(120)
  })

  it('then needs the current bid plus a step that grows with the price', () => {
    expect(minimumBid({ currentBid: 60, startingBid: 50 })).toBe(65)
    expect(minimumBid({ currentBid: 120, startingBid: 50 })).toBe(130)
    expect(minimumBid({ currentBid: 640, startingBid: 50 })).toBe(665)
    expect(minimumBid({ currentBid: 1200, startingBid: 50 })).toBe(1250)
  })

  it('uses the step for the price band the current bid is in', () => {
    expect([99, 100, 499, 500, 999, 1000].map(bidIncrement)).toEqual([5, 10, 10, 25, 25, 50])
  })
})
