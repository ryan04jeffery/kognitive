import {
  auctionStatusFilterSchema,
  createAuctionSchema,
  createUserSchema,
  moderateReviewSchema,
  reassignSchema,
  relistSchema,
  reviewStatusSchema,
  setBalanceSchema,
  teamInputSchema,
  updateAuctionSchema,
  updateUserSchema,
} from '@auction-house/shared'
import { Router } from 'express'
import { z } from 'zod'
import { userCtx } from '../../http/context'
import { createRateLimiter } from '../../http/rate-limit'
import type { RealtimeBus } from '../../realtime/bus'
import { publishSettlement } from '../auctions/settlement.service'
import {
  createAuction,
  deleteAuction,
  listAdminAuctions,
  reassignAuction,
  relistAuction,
  updateAuction,
} from './admin-auctions.service'
import {
  createTeam,
  createUser,
  deleteTeam,
  listAdminUsers,
  listTeams,
  setAvailableBalance,
  updateTeam,
  updateUser,
} from './admin-users.service'
import { requireAdmin } from './admin.middleware'
import { getAnalytics } from './analytics.service'
import { listReviews, moderateReview } from './reviews.service'

const id = z.string().min(1).max(40)
const params = {
  auction: z.object({ auctionId: id }),
  user: z.object({ userId: id }),
  team: z.object({ teamId: id }),
  review: z.object({ reviewId: id }),
}

/** Mounted under /api/s/:sandboxId/admin, after sandbox and user middleware. */
export function createAdminRouter(bus: RealtimeBus) {
  const router = Router({ mergeParams: true })
  router.use(requireAdmin)

  // Admin writes are cheap but each one fans out to every client in the sandbox.
  const limiter = createRateLimiter({ limit: 60, windowMs: 60_000 })
  router.use((req, res, next) => {
    if (req.method !== 'GET') {
      const { sandbox, user } = userCtx(res)
      limiter.consume(`${sandbox.id}:${user.id}`)
    }
    next()
  })

  router.get('/analytics', async (_req, res) => {
    res.json(await getAnalytics(userCtx(res).db))
  })

  // ── auctions

  router.get('/auctions', async (req, res) => {
    res.json(await listAdminAuctions(userCtx(res).db, auctionStatusFilterSchema.parse(req.query)))
  })

  router.post('/auctions', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const auction = await createAuction(db, createAuctionSchema.parse(req.body))
    bus.toSandbox(sandbox.id, 'auction:created', auction)
    res.status(201).json(auction)
  })

  router.patch('/auctions/:auctionId', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { auctionId } = params.auction.parse(req.params)
    const auction = await updateAuction(db, auctionId, updateAuctionSchema.parse(req.body))
    bus.toSandbox(sandbox.id, 'auction:updated', auction)
    res.json(auction)
  })

  router.delete('/auctions/:auctionId', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { auctionId } = params.auction.parse(req.params)
    await deleteAuction(db, auctionId)
    bus.toSandbox(sandbox.id, 'auction:deleted', { auctionId })
    res.status(204).end()
  })

  router.post('/auctions/:auctionId/relist', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { auctionId } = params.auction.parse(req.params)
    const result = await relistAuction(db, auctionId, relistSchema.parse(req.body))
    bus.toSandbox(sandbox.id, 'auction:updated', result.original)
    bus.toSandbox(sandbox.id, 'auction:created', result.relisted)
    res.status(201).json(result)
  })

  router.post('/auctions/:auctionId/reassign', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { auctionId } = params.auction.parse(req.params)
    const result = await reassignAuction(db, auctionId, reassignSchema.parse(req.body))
    publishSettlement(bus, sandbox.id, result)
    res.json(result.auction)
  })

  // ── users

  router.get('/users', async (_req, res) => {
    res.json(await listAdminUsers(userCtx(res).db))
  })

  router.post('/users', async (req, res) => {
    res.status(201).json(await createUser(userCtx(res).db, createUserSchema.parse(req.body)))
  })

  router.patch('/users/:userId', async (req, res) => {
    const { db, sandbox, user: actor } = userCtx(res)
    const { userId } = params.user.parse(req.params)
    const { user, teamMove } = await updateUser(
      db,
      actor.id,
      userId,
      updateUserSchema.parse(req.body),
    )
    if (teamMove) bus.moveUserTeam(sandbox.id, userId, teamMove.from, teamMove.to)
    bus.toUser(sandbox.id, userId, 'profile:updated')
    res.json(user)
  })

  router.put('/users/:userId/balance', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { userId } = params.user.parse(req.params)
    const { availableBalance } = setBalanceSchema.parse(req.body)
    const balance = await setAvailableBalance(db, userId, availableBalance)
    bus.toUser(sandbox.id, userId, 'balance:updated', balance)
    res.json(balance)
  })

  // ── teams

  router.get('/teams', async (_req, res) => {
    res.json(await listTeams(userCtx(res).db))
  })

  router.post('/teams', async (req, res) => {
    res.status(201).json(await createTeam(userCtx(res).db, teamInputSchema.parse(req.body)))
  })

  router.patch('/teams/:teamId', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { teamId } = params.team.parse(req.params)
    const team = await updateTeam(db, teamId, teamInputSchema.partial().parse(req.body))
    for (const member of team.members) bus.toUser(sandbox.id, member.id, 'profile:updated')
    res.json(team)
  })

  router.delete('/teams/:teamId', async (req, res) => {
    const { db, sandbox } = userCtx(res)
    const { teamId } = params.team.parse(req.params)
    const { memberIds } = await deleteTeam(db, teamId)
    for (const memberId of memberIds) {
      bus.moveUserTeam(sandbox.id, memberId, teamId, null)
      bus.toUser(sandbox.id, memberId, 'profile:updated')
    }
    res.status(204).end()
  })

  // ── reviews

  router.get('/reviews', async (req, res) => {
    const status = reviewStatusSchema.optional().parse(req.query.status || undefined)
    res.json(await listReviews(userCtx(res).db, status))
  })

  router.patch('/reviews/:reviewId', async (req, res) => {
    const { db } = userCtx(res)
    const { reviewId } = params.review.parse(req.params)
    const { status } = moderateReviewSchema.parse(req.body)
    await moderateReview(db, reviewId, status)
    res.status(204).end()
  })

  return router
}
