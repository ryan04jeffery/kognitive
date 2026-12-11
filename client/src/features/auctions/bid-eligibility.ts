import { type AuctionCore, type Me, minimumBid } from '@auction-house/shared'

export type BidEligibility =
  | { canBid: true; minimum: number; maximum: number }
  | {
      canBid: false
      reason: 'not-live' | 'admin' | 'other-team' | 'leading' | 'too-low'
      message: string
    }

/**
 * Mirrors the server's bidding rule so the UI can offer a valid range and explain *why* a user
 * can't bid. The server remains the authority; this only drives the interface.
 */
export function bidEligibility(
  auction: Pick<AuctionCore, 'status' | 'currentBid' | 'startingBid' | 'leader' | 'team'>,
  me: Pick<Me, 'id' | 'role' | 'team' | 'availableBalance' | 'heldBalance'>,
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
      message: 'Admins run auctions but can’t bid. Switch to a bidder to try it.',
    }
  }
  if (me.team?.id !== auction.team.id) {
    return {
      canBid: false,
      reason: 'other-team',
      message: me.team
        ? `This lot is for ${auction.team.name} only.`
        : `This lot is for ${auction.team.name} only. Join a team to bid.`,
    }
  }
  if (auction.leader?.id === me.id) {
    return {
      canBid: false,
      reason: 'leading',
      message: 'You’re the highest bidder. Your bid is held until you win or someone outbids you.',
    }
  }
  const minimum = minimumBid(auction)
  if (me.availableBalance < minimum) {
    return {
      canBid: false,
      reason: 'too-low',
      message:
        me.heldBalance > 0
          ? `The minimum bid is ${minimum}, more than you have free. Some of your credits are held in other bids and come back if you’re outbid.`
          : `The minimum bid is ${minimum}, more than you have available.`,
    }
  }
  return { canBid: true, minimum, maximum: me.availableBalance }
}
