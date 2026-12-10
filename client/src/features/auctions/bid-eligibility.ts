import type { AuctionCore, Me } from '@kognitive/shared'

export type BidEligibility =
  | { canBid: true; amount: number }
  | {
      canBid: false
      reason: 'not-live' | 'admin' | 'leading' | 'no-balance' | 'too-low'
      message: string
    }

/**
 * Mirrors the server's all-or-nothing rules so the UI can explain *why* a user can or cannot bid.
 * The server remains the authority; this only drives the interface.
 */
export function bidEligibility(
  auction: Pick<AuctionCore, 'status' | 'currentBid' | 'startingBid' | 'leader'>,
  me: Pick<Me, 'id' | 'role' | 'availableBalance' | 'heldBalance'>,
): BidEligibility {
  if (auction.status !== 'LIVE') {
    return {
      canBid: false,
      reason: 'not-live',
      message:
        auction.status === 'UPCOMING'
          ? 'Bidding opens when the auction starts.'
          : 'This auction has ended.',
    }
  }
  if (me.role === 'ADMIN') {
    return {
      canBid: false,
      reason: 'admin',
      message: 'Admins run auctions but cannot bid. Switch to a bidder persona to try bidding.',
    }
  }
  if (auction.leader?.id === me.id) {
    return {
      canBid: false,
      reason: 'leading',
      message: 'You’re the highest bidder. Your bid is held until you win or are outbid.',
    }
  }
  if (me.availableBalance <= 0) {
    return {
      canBid: false,
      reason: 'no-balance',
      message:
        me.heldBalance > 0
          ? 'All your KogBucks are held by your leading bids. If you’re outbid, they come straight back.'
          : 'You have no KogBucks available right now.',
    }
  }
  const toBeat = auction.currentBid ?? auction.startingBid - 1
  if (me.availableBalance <= toBeat) {
    return {
      canBid: false,
      reason: 'too-low',
      message:
        auction.currentBid === null
          ? 'Your available balance is below the starting bid.'
          : 'Your available balance doesn’t beat the current bid.',
    }
  }
  return { canBid: true, amount: me.availableBalance }
}
