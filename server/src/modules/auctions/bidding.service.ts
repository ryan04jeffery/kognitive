import type { BidErrorCode, OutbidNotice, PlaceBidResponse } from '@kognitive/shared'
import type { ScopedDb, ScopedTx } from '../../db/scoped'
import { AppError, notFound, unauthorized } from '../../http/errors'
import type { RealtimeBus } from '../../realtime/bus'
import { toUserRef } from '../users/users.serialize'
import { auctionCoreInclude, bidInclude, toAuctionCore, toBidView } from './auctions.serialize'

/**
 * All-or-nothing bidding.
 *
 * Rules: a bid is the bidder's entire available balance; it must be at least the starting bid and
 * strictly higher than the current bid; the auction must be live; admins cannot bid; the leader
 * cannot outbid themselves. The bidder's funds move from available to held. The previous leader's
 * hold is released back to their available balance.
 *
 * Concurrency (optimistic): validation reads happen first, then two conditional writes claim the
 * state they were validated against:
 *   1. the auction, `WHERE version = <read version>`, so two bids on the same auction cannot both
 *      win: the second one's UPDATE waits on the row lock, then matches zero rows;
 *   2. the bidder, `WHERE availableBalance = <amount>`, so one user cannot spend the same
 *      KogBucks on two auctions at once.
 * If either claim fails, the transaction rolls back and is retried against fresh state; a retry
 * usually turns into a precise error such as NOT_HIGHER_THAN_CURRENT.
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
  expectedAmount: number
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
  if (auction.currentLeaderId === user.id) {
    throw new BidError(409, 'ALREADY_LEADING', 'You are already the highest bidder')
  }

  const amount = user.availableBalance
  if (amount <= 0) {
    throw new BidError(409, 'NO_BALANCE', 'You have no available KogBucks to bid with')
  }
  if (amount !== input.expectedAmount) {
    throw new BidError(
      409,
      'BALANCE_CHANGED',
      `Your available balance changed to ${amount} KogBucks. Review it and bid again.`,
    )
  }
  if (amount < auction.startingBid) {
    throw new BidError(
      409,
      'BELOW_STARTING_BID',
      `Your balance (${amount}) is below the starting bid of ${auction.startingBid}`,
    )
  }
  if (auction.currentBid !== null && amount <= auction.currentBid) {
    throw new BidError(
      409,
      'NOT_HIGHER_THAN_CURRENT',
      `Your balance (${amount}) does not beat the current bid of ${auction.currentBid}`,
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

  // 2. Hold the bidder's whole available balance, provided it has not changed since we read it.
  const held = await tx.user.updateMany({
    where: { id: user.id, availableBalance: amount },
    data: { availableBalance: 0, heldBalance: { increment: amount } },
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

  const updated = await tx.auction.findUniqueOrThrow({
    where: { id: auction.id },
    include: auctionCoreInclude,
  })

  return {
    response: {
      auction: toAuctionCore(updated),
      bid: toBidView(bid),
      balance: { availableBalance: 0, heldBalance: user.heldBalance + amount },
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
