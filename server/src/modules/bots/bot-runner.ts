import type { ScopedDb } from '../../db/scoped'
import type { RealtimeBus } from '../../realtime/bus'
import { BidError, placeBid, publishBid } from '../auctions/bidding.service'
import { postChatMessage } from '../chat/chat.service'
import { botsNeedingTopUp, chatLine, chooseBotBid, TOP_UP_AMOUNT } from './bot-brain'

export interface BotTuning {
  /** Chance per tick that a sandbox's bots try to bid. */
  bidChance: number
  /** Chance per tick that a bot says something in global chat. */
  chatChance: number
  /** Chance per tick that a bot short of KogBucks gets its allowance. */
  topUpChance: number
}

export const defaultBotTuning: BotTuning = { bidChance: 0.4, chatChance: 0.03, topUpChance: 0.1 }

/**
 * One round of bot activity for one sandbox. Bids go through the exact same placeBid path as
 * people, so every guarantee (the bidding rule, holds, the ledger) applies to bots too.
 */
export async function runBotsForSandbox(
  db: ScopedDb,
  bus: RealtimeBus,
  {
    random = Math.random,
    now = new Date(),
    tuning: overrides = {},
  }: { random?: () => number; now?: Date; tuning?: Partial<BotTuning> } = {},
) {
  const tuning = { ...defaultBotTuning, ...overrides }
  const sandboxId = db.$sandboxId
  const bots = await db.user.findMany({
    where: { isBot: true },
    select: { id: true, teamId: true, availableBalance: true, heldBalance: true },
  })
  if (bots.length === 0) return { bid: null, chatted: false, toppedUp: 0 }

  // Top-ups are recorded in the ledger like any other grant.
  const broke = botsNeedingTopUp(bots).filter(() => random() < tuning.topUpChance)
  for (const bot of broke) {
    const { count } = await db.user.updateMany({
      where: { id: bot.id, availableBalance: bot.availableBalance },
      data: { availableBalance: { increment: TOP_UP_AMOUNT } },
    })
    if (count === 1) {
      await db.ledgerEntry.create({
        data: { sandboxId, userId: bot.id, type: 'GRANT', amount: TOP_UP_AMOUNT },
      })
      bot.availableBalance += TOP_UP_AMOUNT
    }
  }

  let bid: { auctionId: string; botId: string; amount: number } | null = null
  if (random() < tuning.bidChance) {
    const auctions = await db.auction.findMany({
      where: { status: 'LIVE', endsAt: { gt: now } },
      select: {
        id: true,
        teamId: true,
        title: true,
        marketValue: true,
        startingBid: true,
        currentBid: true,
        currentLeaderId: true,
        endsAt: true,
      },
    })
    const choice = chooseBotBid(bots, auctions, now, random)
    if (choice) {
      try {
        const outcome = await placeBid(db, {
          auctionId: choice.auctionId,
          userId: choice.botId,
          amount: choice.amount,
        })
        publishBid(bus, sandboxId, choice.botId, outcome)
        bid = choice
      } catch (error) {
        // Someone (a person, or the clock) got there first. Bots just try again later.
        if (!(error instanceof BidError)) throw error
      }
    }
  }

  let chatted = false
  if (random() < tuning.chatChance) {
    const speaker = bots[Math.floor(random() * bots.length)]!
    const about = await db.auction.findFirst({
      where: { status: 'LIVE' },
      orderBy: { endsAt: 'asc' },
      select: { title: true },
    })
    if (about) {
      const message = await postChatMessage(db, speaker, 'global', chatLine(about.title, random))
      bus.toSandbox(sandboxId, 'chat:message', message)
      chatted = true
    }
  }

  return { bid, chatted, toppedUp: broke.length }
}
