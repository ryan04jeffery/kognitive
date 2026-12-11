import type { AuctionCore, Balance } from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import type { RealtimeBus } from '../../realtime/bus'
import { auctionCoreInclude, toAuctionCore } from './auctions.serialize'

/**
 * Status transitions driven by the clock. Both functions are idempotent and safe to race with
 * each other and with bids: each claims the auction with a conditional update first, so a
 * transition happens exactly once.
 */

export async function activateAuction(db: ScopedDb, auctionId: string, now = new Date()) {
  const { count } = await db.auction.updateMany({
    where: { id: auctionId, status: 'UPCOMING', startsAt: { lte: now } },
    data: { status: 'LIVE', version: { increment: 1 } },
  })
  if (count === 0) return null
  return toAuctionCore(
    await db.auction.findUniqueOrThrow({ where: { id: auctionId }, include: auctionCoreInclude }),
  )
}

export interface Settlement {
  auction: AuctionCore
  winner: { userId: string; amount: number; balance: Balance } | null
}

/**
 * Ends a live auction whose end time has passed. With a leader: their held bid is captured (it
 * leaves their balance for good), the bid is marked WON and an order is created. Without one: the
 * auction is UNSOLD and waits for an admin to relist or reassign it.
 */
export async function settleAuction(db: ScopedDb, auctionId: string, now = new Date()) {
  const sandboxId = db.$sandboxId
  return db.$transaction(async (tx): Promise<Settlement | null> => {
    const auction = await tx.auction.findUnique({ where: { id: auctionId } })
    if (!auction || auction.status !== 'LIVE' || auction.endsAt > now) return null

    const leaderId = auction.currentLeaderId
    const amount = auction.currentBid
    const sold = leaderId !== null && amount !== null

    const claimed = await tx.auction.updateMany({
      where: { id: auction.id, version: auction.version, status: 'LIVE' },
      data: {
        status: 'ENDED',
        resolution: sold ? 'SOLD' : 'UNSOLD',
        winnerId: sold ? leaderId : null,
        version: { increment: 1 },
      },
    })
    // Lost a race with a last-moment bid or another settler; the next tick will retry.
    if (claimed.count !== 1) return null

    let winner: Settlement['winner'] = null
    if (sold) {
      const user = await tx.user.update({
        where: { id: leaderId },
        data: { heldBalance: { decrement: amount } },
      })
      await tx.bid.updateMany({
        where: { auctionId: auction.id, status: 'LEADING' },
        data: { status: 'WON' },
      })
      await tx.ledgerEntry.create({
        data: {
          sandboxId,
          userId: leaderId,
          auctionId: auction.id,
          type: 'CAPTURE',
          amount,
          createdAt: now,
        },
      })
      await tx.order.create({
        data: { sandboxId, auctionId: auction.id, userId: leaderId, amount, createdAt: now },
      })
      winner = {
        userId: leaderId,
        amount,
        balance: { availableBalance: user.availableBalance, heldBalance: user.heldBalance },
      }
    }

    const ended = await tx.auction.findUniqueOrThrow({
      where: { id: auction.id },
      include: auctionCoreInclude,
    })
    return { auction: toAuctionCore(ended), winner }
  })
}

export function publishSettlement(bus: RealtimeBus, sandboxId: string, settlement: Settlement) {
  bus.toSandbox(sandboxId, 'auction:updated', settlement.auction)
  if (settlement.winner) {
    const { userId, amount, balance } = settlement.winner
    bus.toUser(sandboxId, userId, 'auction:won', {
      auctionId: settlement.auction.id,
      auctionTitle: settlement.auction.title,
      amount,
    })
    bus.toUser(sandboxId, userId, 'balance:updated', balance)
  }
}
