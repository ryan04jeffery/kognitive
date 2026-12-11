import {
  type BidErrorCode,
  minimumBid,
  type OutbidNotice,
  type PlaceBidResponse,
} from '@auction-house/shared'
import type { ScopedDb, ScopedTx } from '../../db/scoped'
import { AppError, notFound, unauthorized } from '../../http/errors'
import type { RealtimeBus } from '../../realtime/bus'
import { toUserRef } from '../users/users.serialize'
import { auctionCoreInclude, bidInclude, toAuctionCore, toBidView } from './auctions.serialize'

/**
 * Placing a bid.
 *
 * Rules: the bidder chooses the amount. It must be at least the auction's minimum bid (the
 * starting bid, then the current bid plus a step; see `minimumBid`) and no more than the bidder's
 * available balance. The auction must be live, only members of the auction's team can bid, admins
 * cannot bid, and the leader cannot outbid themselves. The bid amount moves from the bidder's available balance to held, and the previous
 * leader's hold is released back to them.
 *
 * Concurrency (optimistic): validation reads happen first, then two conditional writes claim the
 * state they were validated against:
 *   1. the auction, `WHERE version = <read version>`, so two bids on the same auction cannot both
 *      win: the second one's UPDATE waits on the row lock, then matches zero rows;
 *   2. the bidder, `WHERE availableBalance >= amount`, so one user cannot spend the same
 *      credits on two auctions at once.
 * If either claim fails, the transaction rolls back and is retried against fresh state; a retry
 * usually turns into a precise error such as BID_TOO_LOW.
 */

const MAX_ATTEMPTS = 3

export class BidError extends AppError {
  // Narrows `code` to the documented bid error codes.
  // oxlint-disable-next-line no-useless-constructor
  constructor(status: number, code: BidErrorCode, message: string) {
    super(status, code, message)
  }
}

class ConcurrencyConflict extends Error {}

/** MySQL deadlock / Prisma write-conflict errors are safe to retry like a lost optimistic claim. */
const isRetryableDbError = (error: unknown) =>
  error instanceof Error &&
  (('code' in error && error.code === 'P2034') || /deadlock|lock wait timeout/i.test(error.message))

export interface PlaceBidInput {
  auctionId: string
  userId: string
  amount: number
  now?: Date
}

interface BidOutcome {
  response: PlaceBidResponse
  outbid: { userId: string; notice: OutbidNotice; balance: PlaceBidResponse['balance'] } | null
}

export async function placeBid(db: ScopedDb, input: PlaceBidInput): Promise<BidOutcome> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await db.$transaction((tx) => attemptBid(tx, db.$sandboxId, input))
    } catch (error) {
      const retryable = error instanceof ConcurrencyConflict || isRetryableDbError(error)
      if (!retryable) throw error
      if (attempt >= MAX_ATTEMPTS) {
        throw new BidError(
          409,
          'CONFLICT',
          'Someone else bid at the same moment. Check the new price and try again.',
        )
      }
    }
  }
}

async function attemptBid(
  tx: ScopedTx,
  sandboxId: string,
  input: PlaceBidInput,
): Promise<BidOutcome> {
  const now = input.now ?? new Date()
  const [user, auction] = await Promise.all([
    tx.user.findUnique({ where: { id: input.userId } }),
    tx.auction.findUnique({ where: { id: input.auctionId } }),
  ])
  if (!user) throw unauthorized()
  if (!auction) throw notFound('Auction')

  if (user.role === 'ADMIN') throw new BidError(403, 'ADMIN_CANNOT_BID', 'Admins cannot place bids')
  if (auction.status !== 'LIVE' || now < auction.startsAt || now >= auction.endsAt) {
    throw new BidError(409, 'AUCTION_NOT_LIVE', 'This auction is not accepting bids')
  }
  if (user.teamId !== auction.teamId) {
    throw new BidError(403, 'WRONG_TEAM', 'Only members of this auction’s team can bid on it')
  }
  if (auction.currentLeaderId === user.id) {
    throw new BidError(409, 'ALREADY_LEADING', 'You are already the highest bidder')
  }

  const { amount } = input
  const minimum = minimumBid(auction)
  if (amount < minimum) {
    throw new BidError(
      409,
      'BID_TOO_LOW',
      auction.currentBid === null
        ? `The starting bid is ${minimum} credits`
        : `Bid at least ${minimum} credits to beat the current bid of ${auction.currentBid}`,
    )
  }
  if (amount > user.availableBalance) {
    throw new BidError(
      409,
      'INSUFFICIENT_FUNDS',
      `You have ${user.availableBalance} credits available, which isn't enough for this bid`,
    )
  }

  // 1. Claim the auction at the version we validated against.
  const claimed = await tx.auction.updateMany({
    where: { id: auction.id, version: auction.version, status: 'LIVE' },
    data: {
      currentBid: amount,
      currentLeaderId: user.id,
      bidCount: { increment: 1 },
      version: { increment: 1 },
    },
  })
  if (claimed.count !== 1) throw new ConcurrencyConflict()

  // 2. Hold the bid amount, provided the bidder still has it available.
  const held = await tx.user.updateMany({
    where: { id: user.id, availableBalance: { gte: amount } },
    data: { availableBalance: { decrement: amount }, heldBalance: { increment: amount } },
  })
  if (held.count !== 1) throw new ConcurrencyConflict()

  const ledger = (userId: string, type: 'HOLD' | 'RELEASE', value: number) =>
    tx.ledgerEntry.create({
      data: { sandboxId, userId, auctionId: auction.id, type, amount: value, createdAt: now },
    })

  // 3. Release the previous leader's hold.
  let outbid: BidOutcome['outbid'] = null
  if (auction.currentLeaderId && auction.currentBid !== null) {
    const released = auction.currentBid
    const previous = await tx.user.update({
      where: { id: auction.currentLeaderId },
      data: { availableBalance: { increment: released }, heldBalance: { decrement: released } },
    })
    await tx.bid.updateMany({
      where: { auctionId: auction.id, status: 'LEADING' },
      data: { status: 'OUTBID' },
    })
    await ledger(previous.id, 'RELEASE', released)
    outbid = {
      userId: previous.id,
      balance: { availableBalance: previous.availableBalance, heldBalance: previous.heldBalance },
      notice: {
        auctionId: auction.id,
        auctionTitle: auction.title,
        released,
        newAmount: amount,
        by: toUserRef(user),
      },
    }
  }

  // 4. Record the bid and the hold.
  const bid = await tx.bid.create({
    data: {
      sandboxId,
      auctionId: auction.id,
      userId: user.id,
      amount,
      status: 'LEADING',
      createdAt: now,
    },
    include: bidInclude,
  })
  await ledger(user.id, 'HOLD', amount)

  const [updated, bidder] = await Promise.all([
    tx.auction.findUniqueOrThrow({ where: { id: auction.id }, include: auctionCoreInclude }),
    tx.user.findUniqueOrThrow({ where: { id: user.id } }),
  ])

  return {
    response: {
      auction: toAuctionCore(updated),
      bid: toBidView(bid),
      balance: { availableBalance: bidder.availableBalance, heldBalance: bidder.heldBalance },
    },
    outbid,
  }
}

/** Broadcasts the effects of a successful bid. */
export function publishBid(
  bus: RealtimeBus,
  sandboxId: string,
  userId: string,
  outcome: BidOutcome,
) {
  const { response, outbid } = outcome
  bus.toSandbox(sandboxId, 'bid:placed', { auction: response.auction, bid: response.bid })
  bus.toUser(sandboxId, userId, 'balance:updated', response.balance)
  if (outbid) {
    bus.toUser(sandboxId, outbid.userId, 'outbid', outbid.notice)
    bus.toUser(sandboxId, outbid.userId, 'balance:updated', outbid.balance)
  }
}
