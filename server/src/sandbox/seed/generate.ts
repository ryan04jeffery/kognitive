import { createId } from '@paralleldrive/cuid2'
import { bidIncrement, minimumBid } from '@auction-house/shared'
import type {
  Announcement,
  Auction,
  Bid,
  ChatMessage,
  Favourite,
  LedgerEntry,
  Order,
  Review,
  Team,
  User,
  WishlistItem,
} from '../../generated/prisma/client'
import type { SandboxKind } from '../../generated/prisma/enums'
import {
  ADMIN_PERSON,
  ANNOUNCEMENTS,
  AVATAR_COLORS,
  CATALOG,
  DEMO_EMAIL_DOMAIN,
  GLOBAL_CHAT_LINES,
  PEOPLE,
  REJECTED_REVIEW_TEXT,
  REVIEW_TEXTS,
  TEAM_CHAT_LINES,
  TEAMS,
  type CatalogItem,
} from './catalog'
import { createRandom, type Random } from './random'

/**
 * Generates a complete, internally consistent sandbox data set relative to `now`.
 *
 * Pure: no I/O, and the same `seed` + `now` produce the same content (only ids differ).
 *
 * Rather than writing plausible-looking rows directly, the generator replays a simulated history
 * in time order: allowances are granted, bids are placed under the real bidding rule (at least the
 * minimum bid, at most the bidder's available balance), outbid holds are released and winners'
 * holds are captured when auctions end. Every balance on every user therefore
 * matches the ledger exactly, the same way it will once the live bidding service is running.
 */

export interface GenerateOptions {
  sandboxId: string
  kind: SandboxKind
  now: Date
  seed: number
}

export interface SeedData {
  teams: Team[]
  users: User[]
  auctions: Auction[]
  bids: Bid[]
  ledgerEntries: LedgerEntry[]
  orders: Order[]
  reviews: Review[]
  favourites: Favourite[]
  wishlistItems: WishlistItem[]
  chatMessages: ChatMessage[]
  announcements: Announcement[]
}

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

/** Minutes from now until each live auction ends: several finish within minutes of arrival. */
const LIVE_ENDS_IN_MINUTES = [4, 9, 17, 35, 80, 180, 1200]
/** How long ago each ended auction finished. */
const ENDED_AGO = [2 * HOUR, 9 * HOUR, 1 * DAY, 2 * DAY, 3 * DAY, 5 * DAY, 8 * DAY, 12 * DAY]
/** Indexes into ENDED_AGO for auctions that end with no bids (for "Handle Unbidded Items"). */
const UNSOLD_ENDED_INDEXES = new Set([2, 5])
/** Minutes from now until each upcoming auction starts. */
const UPCOMING_STARTS_IN_MINUTES = [20, 120, 360, 1440, 2880]

const HISTORY_START = 15 * DAY
/**
 * Everyone-gets-the-same allowances. The last one lands shortly before the visitor arrives so the
 * personas have plenty of credits to bid with straight away.
 */
const ALLOWANCES = [
  { ago: 8 * DAY, amount: 300 },
  { ago: 3 * HOUR, amount: 1000 },
]
/** Opening grant range, in hundreds of credits; same order of magnitude as item market values. */
const OPENING_GRANT_HUNDREDS = [6, 12] as const

export function generateSandboxData({ sandboxId, kind, now, seed }: GenerateOptions): SeedData {
  const rnd = createRandom(seed)
  const at = (offsetMs: number) => new Date(now.getTime() + offsetMs)
  const historyStart = at(-HISTORY_START)

  const data: SeedData = {
    teams: [],
    users: [],
    auctions: [],
    bids: [],
    ledgerEntries: [],
    orders: [],
    reviews: [],
    favourites: [],
    wishlistItems: [],
    chatMessages: [],
    announcements: [],
  }

  const admin = makeUser({
    sandboxId,
    handle: ADMIN_PERSON.handle,
    displayName: ADMIN_PERSON.displayName,
    role: 'ADMIN',
    teamId: null,
    isBot: false,
    avatarColor: 'indigo',
    createdAt: historyStart,
  })
  data.users.push(admin)

  if (kind === 'BLANK') return data

  // ── Teams and people ────────────────────────────────────────────────────────────────────────
  data.teams = TEAMS.map((t) => ({
    id: createId(),
    sandboxId,
    name: t.name,
    color: t.color,
    createdAt: historyStart,
  }))

  const bidders = PEOPLE.map((person, i) =>
    makeUser({
      sandboxId,
      handle: person.handle,
      displayName: person.displayName,
      role: 'USER',
      teamId: data.teams[i % data.teams.length]!.id,
      isBot: person.isBot,
      avatarColor: AVATAR_COLORS[i % AVATAR_COLORS.length]!,
      createdAt: historyStart,
    }),
  )
  data.users.push(...bidders)

  // ── Auctions (timing only; bid-derived fields are filled in by the simulation) ───────────────
  const items = rnd.shuffle(CATALOG)
  let cursor = 0
  const nextItem = () => items[cursor++ % items.length]!
  // Teams take turns, so every team has auctions in every state (and live ones to bid on).
  let teamCursor = rnd.int(0, data.teams.length - 1)
  const nextTeam = () => data.teams[teamCursor++ % data.teams.length]!.id

  const ended = ENDED_AGO.map((ago, i) => {
    const endsAt = at(-ago)
    const auction = makeAuction(sandboxId, now, nextItem(), nextTeam(), {
      startsAt: new Date(endsAt.getTime() - rnd.int(1, 3) * DAY),
      endsAt,
      status: 'ENDED',
    })
    return { auction, attempts: UNSOLD_ENDED_INDEXES.has(i) ? 0 : rnd.int(3, 9) }
  })

  const live = LIVE_ENDS_IN_MINUTES.map((minutes) => {
    const auction = makeAuction(sandboxId, now, nextItem(), nextTeam(), {
      startsAt: at(-rnd.int(1, 48) * HOUR),
      endsAt: at(minutes * MINUTE),
      status: 'LIVE',
    })
    return { auction, attempts: minutes >= 1200 ? rnd.int(1, 2) : rnd.int(2, 7) }
  })

  const upcoming = UPCOMING_STARTS_IN_MINUTES.map((minutes) => {
    const startsAt = at(minutes * MINUTE)
    return makeAuction(sandboxId, now, nextItem(), nextTeam(), {
      startsAt,
      endsAt: new Date(startsAt.getTime() + rnd.int(6, 48) * HOUR),
      status: 'UPCOMING',
    })
  })

  data.auctions = [...ended.map((e) => e.auction), ...live.map((l) => l.auction), ...upcoming]

  // ── Simulated history ───────────────────────────────────────────────────────────────────────
  simulateHistory({
    data,
    rnd,
    now,
    bidders,
    initialGrantAt: historyStart,
    biddable: [...ended, ...live],
  })

  // ── Orders, reviews and engagement ──────────────────────────────────────────────────────────
  addOrdersAndReviews(data, rnd, now, bidders)
  addFavouritesAndWishlists(
    data,
    rnd,
    now,
    bidders,
    live.map((l) => l.auction),
    upcoming,
  )
  addChat(data, rnd, now, bidders)

  data.announcements = ANNOUNCEMENTS.map((a, i) => ({
    id: createId(),
    sandboxId,
    authorId: admin.id,
    title: a.title,
    body: a.body,
    createdAt: at(-[14 * DAY, 3 * HOUR, 1 * HOUR][i]!),
  }))

  return data
}

// ───────────────────────────────────────────────────────────────────────────── simulation

type SimEvent =
  | { at: Date; order: 0; kind: 'grant'; amount: number; users: User[] }
  | { at: Date; order: 1; kind: 'bid'; auction: Auction }
  | { at: Date; order: 2; kind: 'end'; auction: Auction }

function simulateHistory({
  data,
  rnd,
  now,
  bidders,
  initialGrantAt,
  biddable,
}: {
  data: SeedData
  rnd: Random
  now: Date
  bidders: User[]
  initialGrantAt: Date
  biddable: { auction: Auction; attempts: number }[]
}) {
  const sandboxId = bidders[0]!.sandboxId
  const events: SimEvent[] = []

  // Each bidder gets an individual opening grant so balances (and therefore bids) differ.
  for (const user of bidders) {
    events.push({
      at: initialGrantAt,
      order: 0,
      kind: 'grant',
      amount: rnd.int(...OPENING_GRANT_HUNDREDS) * 100,
      users: [user],
    })
  }
  for (const allowance of ALLOWANCES) {
    events.push({
      at: new Date(now.getTime() - allowance.ago),
      order: 0,
      kind: 'grant',
      amount: allowance.amount,
      users: bidders,
    })
  }

  const latestBidTime = now.getTime() - 2 * MINUTE
  for (const { auction, attempts } of biddable) {
    const from = auction.startsAt.getTime()
    const to = Math.min(auction.endsAt.getTime(), latestBidTime)
    for (let i = 0; i < attempts; i++) {
      events.push({ at: new Date(rnd.int(from, to)), order: 1, kind: 'bid', auction })
    }
    if (auction.status === 'ENDED') {
      events.push({ at: auction.endsAt, order: 2, kind: 'end', auction })
    }
  }

  events.sort((a, b) => a.at.getTime() - b.at.getTime() || a.order - b.order)

  const leadingBid = new Map<string, Bid>() // auctionId -> current leading bid
  const ledger = (
    user: User,
    type: LedgerEntry['type'],
    amount: number,
    at: Date,
    auctionId: string | null,
  ) =>
    data.ledgerEntries.push({
      id: createId(),
      sandboxId,
      userId: user.id,
      auctionId,
      type,
      amount,
      createdAt: at,
    })

  const applyBid = (auction: Auction, bidder: User, amount: number, at: Date) => {
    const previous = leadingBid.get(auction.id)
    if (previous) {
      const previousLeader = bidders.find((u) => u.id === previous.userId)!
      previousLeader.heldBalance -= previous.amount
      previousLeader.availableBalance += previous.amount
      previous.status = 'OUTBID'
      ledger(previousLeader, 'RELEASE', previous.amount, at, auction.id)
    }

    bidder.availableBalance -= amount
    bidder.heldBalance += amount
    ledger(bidder, 'HOLD', amount, at, auction.id)

    const bid: Bid = {
      id: createId(),
      sandboxId,
      auctionId: auction.id,
      userId: bidder.id,
      amount,
      status: 'LEADING',
      createdAt: at,
    }
    data.bids.push(bid)
    leadingBid.set(auction.id, bid)

    auction.currentBid = amount
    auction.currentLeaderId = bidder.id
    auction.bidCount += 1
    auction.version += 1
    auction.updatedAt = at
  }

  for (const event of events) {
    if (event.kind === 'grant') {
      for (const user of event.users) {
        user.availableBalance += event.amount
        ledger(user, 'GRANT', event.amount, event.at, null)
      }
      continue
    }

    const { auction } = event

    if (event.kind === 'bid') {
      const minimum = minimumBid(auction)
      // Each bidder values the item differently; nobody bids past what they think it's worth.
      const candidates = bidders.filter(
        (u) =>
          u.teamId === auction.teamId &&
          u.id !== auction.currentLeaderId &&
          u.availableBalance >= minimum &&
          auction.marketValue * 1.25 >= minimum,
      )
      if (candidates.length === 0) continue
      const bidder = rnd.pick(candidates)
      const ceiling = Math.min(
        bidder.availableBalance,
        Math.floor(auction.marketValue * (0.6 + rnd.int(0, 65) / 100)),
      )
      if (ceiling < minimum) continue
      // Often a jump of several steps, otherwise the minimum.
      const jump = rnd.chance(0.6) ? rnd.int(2, 10) * bidIncrement(minimum) : 0
      const amount = Math.min(ceiling, minimum + jump)

      applyBid(auction, bidder, amount, event.at)
      continue
    }

    // event.kind === 'end'
    const winning = leadingBid.get(auction.id)
    auction.updatedAt = event.at
    if (!winning) {
      auction.resolution = 'UNSOLD'
      continue
    }
    const winner = bidders.find((u) => u.id === winning.userId)!
    winner.heldBalance -= winning.amount
    winning.status = 'WON'
    ledger(winner, 'CAPTURE', winning.amount, event.at, auction.id)
    auction.resolution = 'SOLD'
    auction.winnerId = winner.id
  }

  // Nobody you can sign in as starts out leading a live lot, so whoever a visitor picks always has
  // something to bid on. The team's bot makes one last, ordinary bid, topped up through the ledger
  // first if it's short (the same allowance bots get while the demo runs).
  const lastCall = new Date(now.getTime() - MINUTE)
  for (const auction of data.auctions) {
    if (auction.status !== 'LIVE' || !auction.currentLeaderId) continue
    if (bidders.find((u) => u.id === auction.currentLeaderId)!.isBot) continue
    const bot = bidders.find((u) => u.isBot && u.teamId === auction.teamId)
    if (!bot) continue
    const minimum = minimumBid(auction)
    if (bot.availableBalance < minimum) {
      const topUp = minimum - bot.availableBalance
      bot.availableBalance += topUp
      ledger(bot, 'GRANT', topUp, lastCall, null)
    }
    applyBid(auction, bot, minimum, lastCall)
  }
}

// ───────────────────────────────────────────────────────────────────────────── engagement

function addOrdersAndReviews(data: SeedData, rnd: Random, now: Date, bidders: User[]) {
  const sold = data.auctions
    .filter((a) => a.resolution === 'SOLD')
    .sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime())

  for (const auction of sold) {
    const settledLongAgo = now.getTime() - auction.endsAt.getTime() > DAY
    const courier = rnd.chance(0.4)
    data.orders.push({
      id: createId(),
      sandboxId: auction.sandboxId,
      auctionId: auction.id,
      userId: auction.winnerId!,
      amount: auction.currentBid!,
      // Recent wins still need a delivery choice, so the winner persona has something to do.
      deliveryMethod: settledLongAgo ? (courier ? 'COURIER' : 'PICKUP') : null,
      deliveryNote:
        settledLongAgo && courier ? 'Residence building, leave at the front desk' : null,
      createdAt: auction.endsAt,
    })
  }

  const reviewable = data.orders.filter((o) => o.deliveryMethod !== null)
  reviewable.forEach((order, i) => {
    const rating = rnd.pick([5, 5, 4, 4, 3])
    const isNewest = i === reviewable.length - 1
    data.reviews.push({
      id: createId(),
      sandboxId: order.sandboxId,
      auctionId: order.auctionId,
      userId: order.userId,
      rating,
      body: rnd.pick(REVIEW_TEXTS[rating] ?? REVIEW_TEXTS[5]!),
      // The most recent review is still waiting for moderation.
      status: isNewest ? 'PENDING' : 'APPROVED',
      createdAt: new Date(order.createdAt.getTime() + rnd.int(2, 20) * HOUR),
    })
  })

  // One spam review sits in the moderation queue for the admin to reject.
  const spamTarget = sold[0]
  const spammer = bidders.find((u) => u.isBot && u.id !== spamTarget?.winnerId)
  if (spamTarget && spammer) {
    data.reviews.push({
      id: createId(),
      sandboxId: spamTarget.sandboxId,
      auctionId: spamTarget.id,
      userId: spammer.id,
      rating: 5,
      body: REJECTED_REVIEW_TEXT,
      status: 'PENDING',
      createdAt: new Date(now.getTime() - 5 * HOUR),
    })
  }
}

function addFavouritesAndWishlists(
  data: SeedData,
  rnd: Random,
  now: Date,
  bidders: User[],
  live: Auction[],
  upcoming: Auction[],
) {
  for (const user of bidders.filter((u) => !u.isBot)) {
    for (const auction of rnd.sample([...live, ...upcoming], rnd.int(2, 4))) {
      data.favourites.push({
        id: createId(),
        sandboxId: user.sandboxId,
        userId: user.id,
        auctionId: auction.id,
        createdAt: new Date(Math.min(auction.createdAt.getTime() + HOUR, now.getTime())),
      })
    }
    for (const auction of rnd.sample(upcoming, rnd.int(1, 2))) {
      data.wishlistItems.push({
        id: createId(),
        sandboxId: user.sandboxId,
        userId: user.id,
        auctionId: auction.id,
        createdAt: new Date(Math.min(auction.createdAt.getTime() + HOUR, now.getTime())),
      })
    }
  }
}

function addChat(data: SeedData, rnd: Random, now: Date, bidders: User[]) {
  const sandboxId = bidders[0]!.sandboxId
  const randomTime = (fromAgo: number, toAgo: number) =>
    new Date(now.getTime() - rnd.int(toAgo, fromAgo))

  for (const body of rnd.sample(GLOBAL_CHAT_LINES, 20)) {
    data.chatMessages.push({
      id: createId(),
      sandboxId,
      channel: 'GLOBAL',
      teamId: null,
      userId: rnd.pick(bidders).id,
      body,
      createdAt: randomTime(2 * DAY, 3 * MINUTE),
    })
  }

  for (const team of data.teams) {
    const members = bidders.filter((u) => u.teamId === team.id)
    for (const body of rnd.sample(TEAM_CHAT_LINES, 5)) {
      data.chatMessages.push({
        id: createId(),
        sandboxId,
        channel: 'TEAM',
        teamId: team.id,
        userId: rnd.pick(members).id,
        body,
        createdAt: randomTime(2 * DAY, 10 * MINUTE),
      })
    }
  }

  data.chatMessages.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
}

// ───────────────────────────────────────────────────────────────────────────── builders

function makeUser(input: {
  sandboxId: string
  handle: string
  displayName: string
  role: User['role']
  teamId: string | null
  isBot: boolean
  avatarColor: string
  createdAt: Date
}): User {
  return {
    id: createId(),
    sandboxId: input.sandboxId,
    email: `${input.handle}@${DEMO_EMAIL_DOMAIN}`,
    displayName: input.displayName,
    role: input.role,
    teamId: input.teamId,
    availableBalance: 0,
    heldBalance: 0,
    isBot: input.isBot,
    avatarColor: input.avatarColor,
    createdAt: input.createdAt,
  }
}

function makeAuction(
  sandboxId: string,
  now: Date,
  item: CatalogItem,
  teamId: string,
  timing: { startsAt: Date; endsAt: Date; status: Auction['status'] },
): Auction {
  // Listed a day before it opens, but never "created" in the future.
  const createdAt = new Date(Math.min(timing.startsAt.getTime() - DAY, now.getTime() - HOUR))
  return {
    id: createId(),
    sandboxId,
    title: item.title,
    description: item.description,
    category: item.category,
    teamId,
    imageUrl: null, // seeded items use generated category artwork in the UI
    marketValue: item.marketValue,
    startingBid: Math.max(10, Math.round((item.marketValue * 0.3) / 10) * 10),
    startsAt: timing.startsAt,
    endsAt: timing.endsAt,
    status: timing.status,
    resolution: null,
    currentBid: null,
    currentLeaderId: null,
    bidCount: 0,
    winnerId: null,
    version: 0,
    relistedFromId: null,
    createdAt,
    updatedAt: createdAt,
  }
}
