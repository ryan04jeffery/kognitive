import { bidIncrement, minimumBid } from '@auction-house/shared'

/**
 * What a simulated bidder does, as a pure function of the sandbox state and a random source, so it
 * can be tested without a database or a clock.
 *
 * Bots follow the same rules as people: only their own team's auctions, at least the minimum bid, at
 * most what they have available.
 * They don't chase a price past about 1.25x the item's value, usually bid the minimum or a few
 * steps over it, and lean strongly towards auctions that end soon.
 */

export interface BotState {
  id: string
  teamId: string | null
  availableBalance: number
  heldBalance: number
}

export interface AuctionState {
  id: string
  /** Only this team's members can bid. */
  teamId: string
  title: string
  marketValue: number
  startingBid: number
  currentBid: number | null
  currentLeaderId: string | null
  endsAt: Date
}

export interface BotBid {
  botId: string
  auctionId: string
  amount: number
}

/** Don't bid in the final seconds: it would look like sniping and races the scheduler. */
export const MIN_TIME_LEFT_MS = 5_000
/** Bots stop bidding once the minimum bid passes this multiple of the item's value. */
export const MAX_VALUE_MULTIPLE = 1.25

export function chooseBotBid(
  bots: BotState[],
  auctions: AuctionState[],
  now: Date,
  random: () => number,
): BotBid | null {
  const options: { bot: BotState; auction: AuctionState; weight: number }[] = []
  for (const auction of auctions) {
    const msLeft = auction.endsAt.getTime() - now.getTime()
    if (msLeft < MIN_TIME_LEFT_MS) continue
    const minimum = minimumBid(auction)
    if (minimum > auction.marketValue * MAX_VALUE_MULTIPLE) continue
    for (const bot of bots) {
      if (bot.teamId !== auction.teamId) continue
      if (auction.currentLeaderId === bot.id) continue
      if (bot.availableBalance < minimum) continue
      // Sooner-ending auctions are much more likely: weight ~ 1 / minutes left.
      options.push({ bot, auction, weight: 1 / (1 + msLeft / 60_000) })
    }
  }
  if (options.length === 0) return null

  const total = options.reduce((t, o) => t + o.weight, 0)
  let pick = random() * total
  let chosen = options[options.length - 1]!
  for (const option of options) {
    pick -= option.weight
    if (pick <= 0) {
      chosen = option
      break
    }
  }

  const { bot, auction } = chosen
  const minimum = minimumBid(auction)
  // Each bid, the bot decides what the item is worth to it right now, and sometimes jumps ahead.
  const worth = Math.round(auction.marketValue * (0.75 + 0.5 * random()))
  const ceiling = Math.min(bot.availableBalance, worth)
  const jump = random() < 0.5 ? (1 + Math.floor(random() * 5)) * bidIncrement(minimum) : 0
  const amount = Math.max(minimum, Math.min(ceiling, minimum + jump))
  return { botId: bot.id, auctionId: auction.id, amount }
}

/**
 * Bots that are nearly out of credits get an allowance now and then (as people did in the
 * original app), so the demo never goes quiet.
 */
export const TOP_UP_BELOW = 150
export const TOP_UP_AMOUNT = 400
/** Bots never hold more than this in total, so they can't out-earn the people. */
export const BOT_WEALTH_CAP = 1500

export function botsNeedingTopUp(bots: BotState[]) {
  return bots.filter(
    (b) =>
      b.availableBalance < TOP_UP_BELOW &&
      b.availableBalance + b.heldBalance + TOP_UP_AMOUNT <= BOT_WEALTH_CAP,
  )
}

const LINES = [
  (t: string) => `Putting a bid in on the ${t}. Wish me luck!`,
  (t: string) => `Anyone else watching the ${t}? 👀`,
  (t: string) => `The ${t} is a steal at this price.`,
  (t: string) => `Just bid on the ${t}. Try and stop me 😄`,
  (t: string) => `Saving my credits for the ${t}.`,
]

export function chatLine(auctionTitle: string, random: () => number) {
  return LINES[Math.floor(random() * LINES.length)]!(auctionTitle)
}
