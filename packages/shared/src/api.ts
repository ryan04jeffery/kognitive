import { z } from 'zod'

/**
 * HTTP + Socket.IO contract shared by server and client. Dates travel as ISO-8601 strings.
 */

// ─────────────────────────────────────────────────────────────── enums

export const auctionStatusSchema = z.enum(['UPCOMING', 'LIVE', 'ENDED'])
export type AuctionStatus = z.infer<typeof auctionStatusSchema>

export const auctionResolutionSchema = z.enum(['SOLD', 'UNSOLD', 'REASSIGNED', 'RELISTED'])
export type AuctionResolution = z.infer<typeof auctionResolutionSchema>

export const roleSchema = z.enum(['ADMIN', 'USER'])
export type Role = z.infer<typeof roleSchema>

export const bidStatusSchema = z.enum(['LEADING', 'OUTBID', 'WON'])

// ─────────────────────────────────────────────────────────────── people

export const teamRefSchema = z.object({ id: z.string(), name: z.string(), color: z.string() })
export type TeamRef = z.infer<typeof teamRefSchema>

export const userRefSchema = z.object({
  id: z.string(),
  displayName: z.string(),
  avatarColor: z.string(),
})
export type UserRef = z.infer<typeof userRefSchema>

export const personaSchema = userRefSchema.extend({
  role: roleSchema,
  email: z.string(),
  team: teamRefSchema.nullable(),
})
export type Persona = z.infer<typeof personaSchema>

export const meSchema = personaSchema.extend({
  availableBalance: z.number().int(),
  heldBalance: z.number().int(),
})
export type Me = z.infer<typeof meSchema>

export const balanceSchema = z.object({
  availableBalance: z.number().int(),
  heldBalance: z.number().int(),
})
export type Balance = z.infer<typeof balanceSchema>

// ─────────────────────────────────────────────────────────────── auctions

/** Fields identical for every viewer; this is what gets broadcast over sockets. */
export const auctionCoreSchema = z.object({
  id: z.string(),
  title: z.string(),
  category: z.string(),
  imageUrl: z.string().nullable(),
  marketValue: z.number().int(),
  startingBid: z.number().int(),
  startsAt: z.iso.datetime(),
  endsAt: z.iso.datetime(),
  status: auctionStatusSchema,
  resolution: auctionResolutionSchema.nullable(),
  currentBid: z.number().int().nullable(),
  bidCount: z.number().int(),
  leader: userRefSchema.nullable(),
  winner: userRefSchema.nullable(),
})
export type AuctionCore = z.infer<typeof auctionCoreSchema>

/** Per-viewer flags, merged onto the core for list and detail responses. */
export const auctionViewerSchema = z.object({
  isFavourite: z.boolean(),
  isWishlisted: z.boolean(),
})

export const auctionSummarySchema = auctionCoreSchema.extend(auctionViewerSchema.shape)
export type AuctionSummary = z.infer<typeof auctionSummarySchema>

export const bidViewSchema = z.object({
  id: z.string(),
  amount: z.number().int(),
  status: bidStatusSchema,
  createdAt: z.iso.datetime(),
  bidder: userRefSchema,
})
export type BidView = z.infer<typeof bidViewSchema>

export const publicReviewSchema = z.object({
  id: z.string(),
  rating: z.number().int(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  author: userRefSchema,
})
export type PublicReview = z.infer<typeof publicReviewSchema>

export const auctionDetailSchema = auctionSummarySchema.extend({
  description: z.string(),
  bids: z.array(bidViewSchema),
  /** Approved reviews only. */
  reviews: z.array(publicReviewSchema),
})
export type AuctionDetail = z.infer<typeof auctionDetailSchema>

export const AUCTION_SORTS = [
  'ending-soon',
  'highest-bid',
  'most-bids',
  'newest',
  'lowest-value',
] as const
export const auctionSortSchema = z.enum(AUCTION_SORTS)
export type AuctionSort = z.infer<typeof auctionSortSchema>

export const AUCTION_VIEWS = ['live', 'upcoming', 'ended', 'favourites', 'wishlist', 'all'] as const
export const auctionViewSchema = z.enum(AUCTION_VIEWS)
export type AuctionView = z.infer<typeof auctionViewSchema>

export const listAuctionsQuerySchema = z.object({
  view: auctionViewSchema.default('live'),
  sort: auctionSortSchema.default('ending-soon'),
  q: z.string().trim().max(100).optional(),
})
export type ListAuctionsQuery = z.input<typeof listAuctionsQuerySchema>

// ─────────────────────────────────────────────────────────────── bidding

/**
 * All-or-nothing bids carry no amount of their own: the bid is the bidder's entire available
 * balance. The client sends the balance it showed the user so that, if the balance changed in
 * the meantime (e.g. funds were released), the server refuses instead of bidding a surprise amount.
 */
export const placeBidRequestSchema = z.object({
  expectedAmount: z.number().int().positive(),
})
export type PlaceBidRequest = z.infer<typeof placeBidRequestSchema>

export const placeBidResponseSchema = z.object({
  auction: auctionCoreSchema,
  bid: bidViewSchema,
  balance: balanceSchema,
})
export type PlaceBidResponse = z.infer<typeof placeBidResponseSchema>

export const BID_ERROR_CODES = [
  'AUCTION_NOT_LIVE',
  'ADMIN_CANNOT_BID',
  'ALREADY_LEADING',
  'NO_BALANCE',
  'BELOW_STARTING_BID',
  'NOT_HIGHER_THAN_CURRENT',
  'BALANCE_CHANGED',
  'CONFLICT',
] as const
export type BidErrorCode = (typeof BID_ERROR_CODES)[number]

// ─────────────────────────────────────────────────────────────── sessions

export const createSessionRequestSchema = z.object({ userId: z.string().min(1) })
export const createSessionResponseSchema = z.object({ token: z.string(), me: meSchema })
export type CreateSessionResponse = z.infer<typeof createSessionResponseSchema>

export const createSandboxRequestSchema = z.object({ kind: z.enum(['DEMO', 'BLANK']) })
export const createSandboxResponseSchema = z.object({ sandboxId: z.string() })

// ─────────────────────────────────────────────────────────────── chat & announcements

export const CHAT_MESSAGE_MAX = 500
export const ANNOUNCEMENT_TITLE_MAX = 120
export const ANNOUNCEMENT_BODY_MAX = 1000
export const CHAT_PAGE_SIZE = 50

export const chatChannelSchema = z.enum(['global', 'team'])
export type ChatChannel = z.infer<typeof chatChannelSchema>

export const chatAuthorSchema = userRefSchema.extend({
  role: roleSchema,
  team: teamRefSchema.nullable(),
})

export const chatMessageSchema = z.object({
  id: z.string(),
  channel: chatChannelSchema,
  teamId: z.string().nullable(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  author: chatAuthorSchema,
})
export type ChatMessage = z.infer<typeof chatMessageSchema>

export const chatPageSchema = z.object({
  /** Oldest first, so it can be rendered top-to-bottom. */
  messages: z.array(chatMessageSchema),
  /** Pass as `before` to fetch the previous page; null when there is no older history. */
  nextCursor: z.string().nullable(),
})
export type ChatPage = z.infer<typeof chatPageSchema>

export const chatHistoryQuerySchema = z.object({
  before: z.string().max(40).optional(),
  limit: z.coerce.number().int().min(1).max(CHAT_PAGE_SIZE).default(CHAT_PAGE_SIZE),
})

/** Trimmed, non-empty, and within the size limit. */
const messageText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .min(1, `${label} cannot be empty`)
    .max(max, `${label} must be at most ${max} characters`)

export const sendChatMessageSchema = z.object({ body: messageText(CHAT_MESSAGE_MAX, 'Message') })

export const announcementSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  author: userRefSchema,
})
export type Announcement = z.infer<typeof announcementSchema>

export const createAnnouncementSchema = z.object({
  title: messageText(ANNOUNCEMENT_TITLE_MAX, 'Title'),
  body: messageText(ANNOUNCEMENT_BODY_MAX, 'Message'),
})
export type CreateAnnouncement = z.infer<typeof createAnnouncementSchema>

// ─────────────────────────────────────────────────────────────── errors

export const apiErrorSchema = z.object({
  error: z.object({ code: z.string(), message: z.string() }),
})
export type ApiError = z.infer<typeof apiErrorSchema>

// ─────────────────────────────────────────────────────────────── sockets

export const socketRooms = {
  sandbox: (sandboxId: string) => `sbx:${sandboxId}:global`,
  team: (sandboxId: string, teamId: string) => `sbx:${sandboxId}:team:${teamId}`,
  user: (sandboxId: string, userId: string) => `sbx:${sandboxId}:user:${userId}`,
}

export interface OutbidNotice {
  auctionId: string
  auctionTitle: string
  released: number
  newAmount: number
  by: UserRef
}

export interface ServerToClientEvents {
  hello: (payload: { serverTime: string }) => void
  'auction:updated': (auction: AuctionCore) => void
  'bid:placed': (payload: { auction: AuctionCore; bid: BidView }) => void
  'balance:updated': (balance: Balance) => void
  outbid: (notice: OutbidNotice) => void
  'auction:won': (payload: { auctionId: string; auctionTitle: string; amount: number }) => void
  'chat:message': (message: ChatMessage) => void
  announcement: (announcement: Announcement) => void
  /** A new auction exists (created or relisted); clients refresh their lists. */
  'auction:created': (auction: AuctionCore) => void
  /** An upcoming auction was withdrawn by an admin. */
  'auction:deleted': (payload: { auctionId: string }) => void
  /** The user's own profile changed (team, role, name); clients refetch it. */
  'profile:updated': () => void
  /** Sandbox-wide change (time fast-forwarded, bots toggled): clients refetch everything. */
  'sandbox:changed': () => void
  /** The sandbox was reset; clients move to its replacement. */
  'sandbox:reset': (payload: { sandboxId: string }) => void
}

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export interface ClientToServerEvents {}

export interface SocketAuth {
  sandboxId: string
  token: string
}
