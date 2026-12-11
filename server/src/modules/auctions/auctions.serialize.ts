import type { AuctionCore, AuctionSummary, BidView } from '@auction-house/shared'
import type { Auction, Bid, User } from '../../generated/prisma/client'
import { toUserRef } from '../users/users.serialize'

const userRefSelect = { select: { id: true, displayName: true, avatarColor: true } } as const

/** Relations needed to render an auction for anyone. */
const teamRefSelect = { select: { id: true, name: true, color: true } } as const

export const auctionCoreInclude = {
  team: teamRefSelect,
  currentLeader: userRefSelect,
  winner: userRefSelect,
} as const

type UserRefRow = Pick<User, 'id' | 'displayName' | 'avatarColor'>
export type AuctionCoreRow = Auction & {
  team: { id: string; name: string; color: string }
  currentLeader: UserRefRow | null
  winner: UserRefRow | null
}

/** Relations for per-viewer flags. */
export const viewerInclude = (userId: string) =>
  ({
    favourites: { where: { userId }, select: { id: true } },
    wishlistItems: { where: { userId }, select: { id: true } },
  }) as const

type ViewerRow = { favourites: { id: string }[]; wishlistItems: { id: string }[] }

export const toAuctionCore = (a: AuctionCoreRow): AuctionCore => ({
  id: a.id,
  title: a.title,
  category: a.category,
  team: a.team,
  imageUrl: a.imageUrl,
  marketValue: a.marketValue,
  startingBid: a.startingBid,
  startsAt: a.startsAt.toISOString(),
  endsAt: a.endsAt.toISOString(),
  status: a.status,
  resolution: a.resolution,
  currentBid: a.currentBid,
  bidCount: a.bidCount,
  leader: a.currentLeader ? toUserRef(a.currentLeader) : null,
  winner: a.winner ? toUserRef(a.winner) : null,
})

export const toAuctionSummary = (a: AuctionCoreRow & ViewerRow): AuctionSummary => ({
  ...toAuctionCore(a),
  isFavourite: a.favourites.length > 0,
  isWishlisted: a.wishlistItems.length > 0,
})

export const bidInclude = { user: userRefSelect } as const

export const toBidView = (b: Bid & { user: UserRefRow }): BidView => ({
  id: b.id,
  amount: b.amount,
  status: b.status,
  createdAt: b.createdAt.toISOString(),
  bidder: toUserRef(b.user),
})
