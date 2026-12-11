import type {
  AuctionDetail,
  AuctionSort,
  AuctionView,
  ListAuctionsQuery,
} from '@auction-house/shared'
import { listAuctionsQuerySchema } from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import type { Prisma } from '../../generated/prisma/client'
import { notFound } from '../../http/errors'
import { toUserRef } from '../users/users.serialize'
import {
  auctionCoreInclude,
  bidInclude,
  toAuctionSummary,
  toBidView,
  viewerInclude,
} from './auctions.serialize'

const viewFilter = (view: AuctionView, userId: string): Prisma.AuctionWhereInput => {
  switch (view) {
    case 'live':
      return { status: 'LIVE' }
    case 'upcoming':
      return { status: 'UPCOMING' }
    case 'ended':
      return { status: 'ENDED' }
    case 'favourites':
      return { favourites: { some: { userId } } }
    case 'wishlist':
      return { wishlistItems: { some: { userId } } }
    case 'all':
      return {}
  }
}

const sortOrder = (
  sort: AuctionSort,
  view: AuctionView,
): Prisma.AuctionOrderByWithRelationInput[] => {
  switch (sort) {
    case 'ending-soon':
      // The default sort means "what happens next": upcoming items by start time, finished ones
      // most recently ended first, everything else by soonest end.
      if (view === 'upcoming') return [{ startsAt: 'asc' }]
      return [{ endsAt: view === 'ended' ? 'desc' : 'asc' }]
    case 'highest-bid':
      return [{ currentBid: { sort: 'desc', nulls: 'last' } }, { endsAt: 'asc' }]
    case 'most-bids':
      return [{ bidCount: 'desc' }, { endsAt: 'asc' }]
    case 'newest':
      return [{ createdAt: 'desc' }]
    case 'lowest-value':
      return [{ marketValue: 'asc' }, { endsAt: 'asc' }]
  }
}

export async function listAuctions(db: ScopedDb, viewerId: string, rawQuery: ListAuctionsQuery) {
  const { view, sort, q } = listAuctionsQuerySchema.parse(rawQuery)
  const search: Prisma.AuctionWhereInput = q
    ? { OR: [{ title: { contains: q } }, { category: { contains: q } }] }
    : {}

  const auctions = await db.auction.findMany({
    where: { AND: [viewFilter(view, viewerId), search] },
    orderBy: [...sortOrder(sort, view), { id: 'asc' }],
    include: { ...auctionCoreInclude, ...viewerInclude(viewerId) },
  })
  return auctions.map(toAuctionSummary)
}

export async function getAuctionDetail(db: ScopedDb, viewerId: string, auctionId: string) {
  const auction = await db.auction.findUnique({
    where: { id: auctionId },
    include: {
      ...auctionCoreInclude,
      ...viewerInclude(viewerId),
      bids: { orderBy: { createdAt: 'desc' }, include: bidInclude },
      reviews: {
        where: { status: 'APPROVED' },
        orderBy: { createdAt: 'desc' },
        include: bidInclude,
      },
    },
  })
  if (!auction) throw notFound('Auction')
  const detail: AuctionDetail = {
    ...toAuctionSummary(auction),
    description: auction.description,
    bids: auction.bids.map(toBidView),
    reviews: auction.reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      body: r.body,
      createdAt: r.createdAt.toISOString(),
      author: toUserRef(r.user),
    })),
  }
  return detail
}

type Marker = 'favourite' | 'wishlistItem'

/** Idempotently adds or removes a favourite / wishlist entry. */
export async function setMarker(
  db: ScopedDb,
  marker: Marker,
  userId: string,
  auctionId: string,
  on: boolean,
) {
  const auction = await db.auction.findUnique({ where: { id: auctionId }, select: { id: true } })
  if (!auction) throw notFound('Auction')

  const delegate = marker === 'favourite' ? db.favourite : db.wishlistItem
  const key = { sandboxId_userId_auctionId: { sandboxId: db.$sandboxId, userId, auctionId } }
  if (on) {
    await (delegate as typeof db.favourite).upsert({
      where: key,
      create: { sandboxId: db.$sandboxId, userId, auctionId },
      update: {},
    })
  } else {
    await (delegate as typeof db.favourite).deleteMany({ where: { userId, auctionId } })
  }
}
