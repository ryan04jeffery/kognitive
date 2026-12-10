/**
 * The auction's bidding rule, shared by the server, the bots, the seed data and the UI.
 *
 * A bid can be any amount from the minimum up to what the bidder has available. The minimum is
 * the starting bid while there are no bids, then the current bid plus a step that grows with the
 * price (like most real auctions), so a bid always moves the price by a meaningful amount.
 */

/** The smallest raise over `currentBid`. */
export function bidIncrement(currentBid: number): number {
  if (currentBid < 100) return 5
  if (currentBid < 500) return 10
  if (currentBid < 1000) return 25
  return 50
}

/** The lowest bid the auction will accept right now. */
export function minimumBid(auction: { currentBid: number | null; startingBid: number }): number {
  return auction.currentBid === null
    ? auction.startingBid
    : auction.currentBid + bidIncrement(auction.currentBid)
}
