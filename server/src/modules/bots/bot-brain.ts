/**
 * What a simulated bidder does, as a pure function of the sandbox state and a random source, so it
 * can be tested without a database or a clock.
 *
 * Bots follow the same all-or-nothing rule as people: a bid is the bot's entire available balance,
 * so (like people) they often pay well over market value. They bid wherever that balance beats the
 * current price, and lean strongly towards auctions that end soon.
 */

export interface BotState {
  id: string
  availableBalance: number
  heldBalance: number
}

export interface AuctionState {
  id: string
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

export function chooseBotBid(
  bots: BotState[],
  auctions: AuctionState[],
  now: Date,
  random: () => number,
): BotBid | null {
  const options: (BotBid & { weight: number })[] = []
  for (const auction of auctions) {
    const msLeft = auction.endsAt.getTime() - now.getTime()
    if (msLeft < MIN_TIME_LEFT_MS) continue
    for (const bot of bots) {
      const amount = bot.availableBalance
      if (auction.currentLeaderId === bot.id) continue
      if (amount < auction.startingBid) continue
      if (auction.currentBid !== null && amount <= auction.currentBid) continue
      // Sooner-ending auctions are much more likely: weight ~ 1 / minutes left.
      options.push({
        botId: bot.id,
        auctionId: auction.id,
        amount,
        weight: 1 / (1 + msLeft / 60_000),
      })
    }
  }
  if (options.length === 0) return null

  const total = options.reduce((t, o) => t + o.weight, 0)
  let pick = random() * total
  for (const { weight, ...bid } of options) {
    pick -= weight
    if (pick <= 0) return bid
  }
  const { weight: _weight, ...last } = options[options.length - 1]!
  return last
}

/**
 * Under all-or-nothing, a leading bot has nothing left to bid with, so bots that can't afford
 * anything get an allowance now and then (as people did in the original app). Without it every
 * bot ends up leading something and the demo goes quiet.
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
  (t: string) => `Going all in on the ${t}. Wish me luck!`,
  (t: string) => `Anyone else watching the ${t}? 👀`,
  (t: string) => `The ${t} is a steal at this price.`,
  (t: string) => `Just bid on the ${t}. Try and stop me 😄`,
  (t: string) => `Saving my KogBucks for the ${t}.`,
]

export function chatLine(auctionTitle: string, random: () => number) {
  return LINES[Math.floor(random() * LINES.length)]!(auctionTitle)
}
