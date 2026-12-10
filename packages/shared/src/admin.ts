import { z } from 'zod'
import {
  auctionCoreSchema,
  auctionResolutionSchema,
  auctionStatusSchema,
  roleSchema,
  teamRefSchema,
  userRefSchema,
} from './api'

/** Contracts for the admin dashboard and the bidder's "My wins" page. */

export const AUCTION_CATEGORIES = [
  'Tech',
  'Audio',
  'Home',
  'Gaming',
  'Experiences',
  'Campus',
] as const
export const TEAM_COLORS = [
  'rose',
  'orange',
  'amber',
  'lime',
  'emerald',
  'teal',
  'sky',
  'indigo',
  'violet',
  'fuchsia',
] as const

const MAX_KOGBUCKS = 1_000_000
const kogBucks = z.number().int().min(0).max(MAX_KOGBUCKS)
const isoDate = z.iso.datetime({ offset: true })
const trimmed = (min: number, max: number, label: string) =>
  z
    .string()
    .trim()
    .min(min, `${label} must be at least ${min} characters`)
    .max(max, `${label} must be at most ${max} characters`)

// ─────────────────────────────────────────────────────────────── auctions

const auctionFields = z.object({
  title: trimmed(3, 120, 'Title'),
  description: trimmed(10, 2000, 'Description'),
  category: z.enum(AUCTION_CATEGORIES),
  teamId: z.string().min(1, 'Choose the team this auction is for'),
  imageUrl: z
    .url({ protocol: /^https$/ })
    .max(500)
    .nullable()
    .optional(),
  marketValue: kogBucks.min(1),
  startingBid: kogBucks.min(1),
  startsAt: isoDate,
  endsAt: isoDate,
})

const endsAfterStart = (v: { startsAt?: string; endsAt?: string }) =>
  !v.startsAt || !v.endsAt || Date.parse(v.endsAt) > Date.parse(v.startsAt)

export const createAuctionSchema = auctionFields.refine(endsAfterStart, {
  message: 'The auction must end after it starts',
  path: ['endsAt'],
})
export type CreateAuctionInput = z.infer<typeof createAuctionSchema>

export const updateAuctionSchema = auctionFields.partial().refine(endsAfterStart, {
  message: 'The auction must end after it starts',
  path: ['endsAt'],
})
export type UpdateAuctionInput = z.infer<typeof updateAuctionSchema>

export const adminAuctionSchema = auctionCoreSchema.extend({
  description: z.string(),
  relistedFromId: z.string().nullable(),
})
export type AdminAuction = z.infer<typeof adminAuctionSchema>

export const relistSchema = z
  .object({ startsAt: isoDate, endsAt: isoDate, startingBid: kogBucks.min(1).optional() })
  .refine(endsAfterStart, { message: 'The auction must end after it starts', path: ['endsAt'] })
export type RelistInput = z.infer<typeof relistSchema>

export const reassignSchema = z.object({ userId: z.string().min(1), price: kogBucks })
export type ReassignInput = z.infer<typeof reassignSchema>

// ─────────────────────────────────────────────────────────────── users & teams

export const adminUserSchema = userRefSchema.extend({
  email: z.string(),
  role: roleSchema,
  team: teamRefSchema.nullable(),
  availableBalance: z.number().int(),
  heldBalance: z.number().int(),
  isBot: z.boolean(),
  bidCount: z.number().int(),
  winCount: z.number().int(),
  createdAt: isoDate,
})
export type AdminUser = z.infer<typeof adminUserSchema>

export const createUserSchema = z.object({
  displayName: trimmed(2, 60, 'Name'),
  email: z.email().max(191),
  role: roleSchema,
  teamId: z.string().nullable(),
  availableBalance: kogBucks,
})
export type CreateUserInput = z.infer<typeof createUserSchema>

export const updateUserSchema = createUserSchema.omit({ availableBalance: true }).partial()
export type UpdateUserInput = z.infer<typeof updateUserSchema>

export const setBalanceSchema = z.object({ availableBalance: kogBucks })

export const adminTeamSchema = teamRefSchema.extend({
  members: z.array(userRefSchema),
  createdAt: isoDate,
})
export type AdminTeam = z.infer<typeof adminTeamSchema>

export const teamInputSchema = z.object({
  name: trimmed(2, 60, 'Team name'),
  color: z.enum(TEAM_COLORS),
})
export type TeamInput = z.infer<typeof teamInputSchema>

// ─────────────────────────────────────────────────────────────── reviews

export const reviewStatusSchema = z.enum(['PENDING', 'APPROVED', 'REJECTED'])
export type ReviewStatus = z.infer<typeof reviewStatusSchema>

export const reviewViewSchema = z.object({
  id: z.string(),
  rating: z.number().int(),
  body: z.string(),
  status: reviewStatusSchema,
  createdAt: isoDate,
  author: userRefSchema,
  auction: z.object({ id: z.string(), title: z.string(), category: z.string() }),
})
export type ReviewView = z.infer<typeof reviewViewSchema>

export const moderateReviewSchema = z.object({ status: reviewStatusSchema })

export const createReviewSchema = z.object({
  rating: z.number().int().min(1).max(5),
  body: trimmed(10, 1000, 'Review'),
})
export type CreateReviewInput = z.infer<typeof createReviewSchema>

// ─────────────────────────────────────────────────────────────── my wins

export const deliveryMethodSchema = z.enum(['PICKUP', 'COURIER'])
export type DeliveryMethod = z.infer<typeof deliveryMethodSchema>

export const deliveryChoiceSchema = z
  .object({ method: deliveryMethodSchema, note: z.string().trim().max(300).optional() })
  .refine((v) => v.method !== 'COURIER' || (v.note?.length ?? 0) >= 5, {
    message: 'Courier delivery needs an address or drop-off note',
    path: ['note'],
  })
export type DeliveryChoice = z.infer<typeof deliveryChoiceSchema>

export const winSchema = z.object({
  orderId: z.string(),
  amount: z.number().int(),
  deliveryMethod: deliveryMethodSchema.nullable(),
  deliveryNote: z.string().nullable(),
  createdAt: isoDate,
  resolution: auctionResolutionSchema.nullable(),
  auction: z.object({
    id: z.string(),
    title: z.string(),
    category: z.string(),
    imageUrl: z.string().nullable(),
    endsAt: isoDate,
  }),
  review: z
    .object({ rating: z.number().int(), body: z.string(), status: reviewStatusSchema })
    .nullable(),
})
export type Win = z.infer<typeof winSchema>

// ─────────────────────────────────────────────────────────────── analytics

export interface Analytics {
  kpis: {
    liveAuctions: number
    upcomingAuctions: number
    bidsLast24h: number
    activeBiddersLast24h: number
    kogBucksInCirculation: number
    kogBucksSpent: number
    unsoldAwaitingAction: number
    pendingReviews: number
  }
  /** 24 hourly buckets, oldest first. */
  bidsPerHour: { hour: string; bids: number }[]
  /** 14 daily buckets, oldest first. Revenue is KogBucks captured by won auctions. */
  dailySales: { date: string; itemsSold: number; revenue: number }[]
  categoryRevenue: { category: string; revenue: number; itemsSold: number }[]
  teamLeaderboard: {
    team: { id: string; name: string; color: string }
    spent: number
    wins: number
    members: number
  }[]
  topBidders: { user: z.infer<typeof userRefSchema>; spent: number; wins: number; bids: number }[]
}

export const auctionStatusFilterSchema = z.object({
  status: auctionStatusSchema.optional(),
  resolution: auctionResolutionSchema.optional(),
})
