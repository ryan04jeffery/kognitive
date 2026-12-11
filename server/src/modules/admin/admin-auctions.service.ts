import type {
  AdminAuction,
  CreateAuctionInput,
  ReassignInput,
  RelistInput,
  UpdateAuctionInput,
} from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import type { Auction, AuctionResolution, AuctionStatus } from '../../generated/prisma/client'
import { AppError, conflict, notFound } from '../../http/errors'
import {
  auctionCoreInclude,
  toAuctionCore,
  type AuctionCoreRow,
} from '../auctions/auctions.serialize'

const toAdminAuction = (a: AuctionCoreRow): AdminAuction => ({
  ...toAuctionCore(a),
  description: a.description,
  relistedFromId: a.relistedFromId,
})

/** The team an auction is for must exist in this sandbox. */
async function assertTeam(db: Pick<ScopedDb, 'team'>, teamId: string) {
  const team = await db.team.findUnique({ where: { id: teamId } })
  if (!team) throw new AppError(400, 'VALIDATION_ERROR', 'Choose a team that exists')
}

const fetchAdminAuction = async (db: Pick<ScopedDb, 'auction'>, id: string) =>
  toAdminAuction(await db.auction.findUniqueOrThrow({ where: { id }, include: auctionCoreInclude }))

export async function listAdminAuctions(
  db: ScopedDb,
  filter: { status?: AuctionStatus; resolution?: AuctionResolution } = {},
) {
  const auctions = await db.auction.findMany({
    where: filter,
    orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
    include: auctionCoreInclude,
  })
  return auctions.map(toAdminAuction)
}

/** Auctions start live straight away if their start time is already here. */
const statusFor = (startsAt: Date, now: Date): AuctionStatus =>
  startsAt <= now ? 'LIVE' : 'UPCOMING'

export async function createAuction(db: ScopedDb, input: CreateAuctionInput, now = new Date()) {
  const startsAt = new Date(input.startsAt)
  const endsAt = new Date(input.endsAt)
  if (endsAt <= now) throw new AppError(400, 'VALIDATION_ERROR', 'The end time is in the past')
  if (input.startingBid > input.marketValue * 2)
    throw new AppError(400, 'VALIDATION_ERROR', 'Starting bid is more than twice the market value')
  await assertTeam(db, input.teamId)

  const auction = await db.auction.create({
    data: {
      sandboxId: db.$sandboxId,
      title: input.title,
      description: input.description,
      category: input.category,
      teamId: input.teamId,
      imageUrl: input.imageUrl ?? null,
      marketValue: input.marketValue,
      startingBid: input.startingBid,
      startsAt,
      endsAt,
      status: statusFor(startsAt, now),
    },
    include: auctionCoreInclude,
  })
  return toAdminAuction(auction)
}

/**
 * Edits an auction that has not finished. Once someone has bid, the start time and starting bid are
 * part of what they agreed to, so only the wording, image, value and end time can change. Guarded by
 * the auction's version so an edit cannot silently interleave with a bid.
 */
export async function updateAuction(
  db: ScopedDb,
  auctionId: string,
  input: UpdateAuctionInput,
  now = new Date(),
) {
  const auction = await db.auction.findUnique({ where: { id: auctionId } })
  if (!auction) throw notFound('Auction')
  if (auction.status === 'ENDED') throw conflict('Finished auctions cannot be edited')

  const startsAt = input.startsAt ? new Date(input.startsAt) : auction.startsAt
  const endsAt = input.endsAt ? new Date(input.endsAt) : auction.endsAt
  if (
    auction.status === 'LIVE' &&
    input.startsAt &&
    startsAt.getTime() !== auction.startsAt.getTime()
  )
    throw conflict('This auction has already started, so its start time is fixed')
  if (
    auction.bidCount > 0 &&
    input.startingBid !== undefined &&
    input.startingBid !== auction.startingBid
  )
    throw conflict('Bids have been placed, so the starting bid is fixed')
  if (input.teamId !== undefined && input.teamId !== auction.teamId) {
    if (auction.bidCount > 0) throw conflict('Bids have been placed, so the team is fixed')
    await assertTeam(db, input.teamId)
  }
  if (endsAt <= startsAt)
    throw new AppError(400, 'VALIDATION_ERROR', 'The auction must end after it starts')
  if (endsAt <= now) throw new AppError(400, 'VALIDATION_ERROR', 'The end time is in the past')

  const { count } = await db.auction.updateMany({
    where: { id: auctionId, version: auction.version, status: auction.status },
    data: {
      title: input.title,
      description: input.description,
      category: input.category,
      teamId: input.teamId,
      imageUrl: input.imageUrl,
      marketValue: input.marketValue,
      startingBid: input.startingBid,
      startsAt,
      endsAt,
      status: auction.status === 'UPCOMING' ? statusFor(startsAt, now) : auction.status,
      version: { increment: 1 },
    },
  })
  if (count !== 1) throw conflict('The auction changed while you were editing. Reload and retry.')
  return fetchAdminAuction(db, auctionId)
}

/** Deletes an auction nobody has bid on yet. */
export async function deleteAuction(db: ScopedDb, auctionId: string) {
  const auction = await db.auction.findUnique({ where: { id: auctionId } })
  if (!auction) throw notFound('Auction')
  if (auction.status !== 'UPCOMING')
    throw conflict('Only auctions that have not started can be deleted')
  const { count } = await db.auction.deleteMany({
    where: { id: auctionId, version: auction.version, status: 'UPCOMING' },
  })
  if (count !== 1) throw conflict('The auction changed while you were editing. Reload and retry.')
}

const assertUnsold = (auction: Auction | null) => {
  if (!auction) throw notFound('Auction')
  if (auction.status !== 'ENDED' || auction.resolution !== 'UNSOLD')
    throw conflict('Only unsold auctions can be relisted or reassigned')
  return auction
}

/** Copies an unsold item into a fresh auction and marks the original as relisted. */
export async function relistAuction(
  db: ScopedDb,
  auctionId: string,
  input: RelistInput,
  now = new Date(),
) {
  const sandboxId = db.$sandboxId
  const startsAt = new Date(input.startsAt)
  const endsAt = new Date(input.endsAt)
  if (endsAt <= now) throw new AppError(400, 'VALIDATION_ERROR', 'The end time is in the past')

  return db.$transaction(async (tx) => {
    const original = assertUnsold(await tx.auction.findUnique({ where: { id: auctionId } }))
    const claimed = await tx.auction.updateMany({
      where: { id: original.id, version: original.version, resolution: 'UNSOLD' },
      data: { resolution: 'RELISTED', version: { increment: 1 } },
    })
    if (claimed.count !== 1) throw conflict('Someone else already dealt with this item')

    const copy = await tx.auction.create({
      data: {
        sandboxId,
        title: original.title,
        description: original.description,
        category: original.category,
        teamId: original.teamId,
        imageUrl: original.imageUrl,
        marketValue: original.marketValue,
        startingBid: input.startingBid ?? original.startingBid,
        startsAt,
        endsAt,
        status: statusFor(startsAt, now),
        relistedFromId: original.id,
      },
    })
    return {
      original: await fetchAdminAuction(tx, original.id),
      relisted: await fetchAdminAuction(tx, copy.id),
    }
  })
}

/**
 * Gives an unsold item to a user for a price. The money moves through the ledger exactly as a won
 * bid would (HOLD then CAPTURE), so balances, analytics and the audit trail all agree.
 */
export async function reassignAuction(db: ScopedDb, auctionId: string, input: ReassignInput) {
  const sandboxId = db.$sandboxId
  return db.$transaction(async (tx) => {
    const auction = assertUnsold(await tx.auction.findUnique({ where: { id: auctionId } }))
    const user = await tx.user.findUnique({ where: { id: input.userId } })
    if (!user) throw notFound('User')
    if (user.teamId !== auction.teamId)
      throw conflict(`${user.displayName} isn't in the team this item is for`, 'WRONG_TEAM')
    if (user.availableBalance < input.price)
      throw conflict(
        `${user.displayName} only has ${user.availableBalance} credits available`,
        'INSUFFICIENT_FUNDS',
      )

    const claimed = await tx.auction.updateMany({
      where: { id: auction.id, version: auction.version, resolution: 'UNSOLD' },
      data: {
        resolution: 'REASSIGNED',
        winnerId: user.id,
        currentBid: input.price,
        version: { increment: 1 },
      },
    })
    if (claimed.count !== 1) throw conflict('Someone else already dealt with this item')

    const charged = await tx.user.updateMany({
      where: { id: user.id, availableBalance: user.availableBalance },
      data: { availableBalance: { decrement: input.price } },
    })
    if (charged.count !== 1) throw conflict('Their balance just changed. Try again.')

    if (input.price > 0) {
      for (const type of ['HOLD', 'CAPTURE'] as const) {
        await tx.ledgerEntry.create({
          data: { sandboxId, userId: user.id, auctionId: auction.id, type, amount: input.price },
        })
      }
    }
    await tx.order.create({
      data: { sandboxId, auctionId: auction.id, userId: user.id, amount: input.price },
    })

    const updatedUser = await tx.user.findUniqueOrThrow({ where: { id: user.id } })
    return {
      auction: await fetchAdminAuction(tx, auction.id),
      winner: {
        userId: user.id,
        amount: input.price,
        balance: {
          availableBalance: updatedUser.availableBalance,
          heldBalance: updatedUser.heldBalance,
        },
      },
    }
  })
}
