import type {
  CreateReviewInput,
  DeliveryChoice,
  ReviewStatus,
  ReviewView,
  Win,
} from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import { conflict, notFound } from '../../http/errors'
import { toUserRef } from '../users/users.serialize'

const reviewInclude = {
  user: { select: { id: true, displayName: true, avatarColor: true } },
  auction: { select: { id: true, title: true, category: true } },
} as const

export async function listReviews(db: ScopedDb, status?: ReviewStatus) {
  const reviews = await db.review.findMany({
    where: status ? { status } : {},
    include: reviewInclude,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
  })
  return reviews.map((r): ReviewView => ({
    id: r.id,
    rating: r.rating,
    body: r.body,
    status: r.status,
    createdAt: r.createdAt.toISOString(),
    author: toUserRef(r.user),
    auction: r.auction,
  }))
}

export async function moderateReview(db: ScopedDb, reviewId: string, status: ReviewStatus) {
  const review = await db.review.findUnique({ where: { id: reviewId } })
  if (!review) throw notFound('Review')
  await db.review.update({ where: { id: reviewId }, data: { status } })
  return { auctionId: review.auctionId }
}

// ─────────────────────────────────────────────────────────────── my wins

export async function listWins(db: ScopedDb, userId: string): Promise<Win[]> {
  const [orders, reviews] = await Promise.all([
    db.order.findMany({
      where: { userId },
      include: {
        auction: {
          select: {
            id: true,
            title: true,
            category: true,
            imageUrl: true,
            endsAt: true,
            resolution: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    }),
    db.review.findMany({ where: { userId } }),
  ])
  return orders.map((o) => {
    const review = reviews.find((r) => r.auctionId === o.auctionId)
    return {
      orderId: o.id,
      amount: o.amount,
      deliveryMethod: o.deliveryMethod,
      deliveryNote: o.deliveryNote,
      createdAt: o.createdAt.toISOString(),
      resolution: o.auction.resolution,
      auction: {
        id: o.auction.id,
        title: o.auction.title,
        category: o.auction.category,
        imageUrl: o.auction.imageUrl,
        endsAt: o.auction.endsAt.toISOString(),
      },
      review: review ? { rating: review.rating, body: review.body, status: review.status } : null,
    }
  })
}

const ownOrder = async (db: ScopedDb, userId: string, orderId: string) => {
  // Someone else's order is reported as missing rather than forbidden: it does not leak that it exists.
  const order = await db.order.findFirst({ where: { id: orderId, userId } })
  if (!order) throw notFound('Order')
  return order
}

export async function setDelivery(
  db: ScopedDb,
  userId: string,
  orderId: string,
  choice: DeliveryChoice,
) {
  await ownOrder(db, userId, orderId)
  await db.order.update({
    where: { id: orderId },
    data: {
      deliveryMethod: choice.method,
      deliveryNote: choice.method === 'COURIER' ? (choice.note ?? null) : null,
    },
  })
}

export async function createReview(
  db: ScopedDb,
  userId: string,
  orderId: string,
  input: CreateReviewInput,
) {
  const order = await ownOrder(db, userId, orderId)
  const existing = await db.review.findFirst({ where: { userId, auctionId: order.auctionId } })
  if (existing) throw conflict('You have already reviewed this item')
  await db.review.create({
    data: {
      sandboxId: db.$sandboxId,
      userId,
      auctionId: order.auctionId,
      rating: input.rating,
      body: input.body,
    },
  })
}
