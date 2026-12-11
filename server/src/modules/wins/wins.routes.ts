import { createReviewSchema, deliveryChoiceSchema } from '@auction-house/shared'
import { Router } from 'express'
import { z } from 'zod'
import { userCtx } from '../../http/context'
import { createRateLimiter } from '../../http/rate-limit'
import { createReview, listWins, setDelivery } from '../admin/reviews.service'

const orderParam = z.object({ orderId: z.string().min(1).max(40) })

/** Mounted under /api/s/:sandboxId/me/wins: the signed-in bidder's won items. */
export function createWinsRouter() {
  const router = Router({ mergeParams: true })
  const limiter = createRateLimiter({ limit: 20, windowMs: 60_000 })

  router.get('/', async (_req, res) => {
    const { db, user } = userCtx(res)
    res.json(await listWins(db, user.id))
  })

  router.put('/:orderId/delivery', async (req, res) => {
    const { db, user, sandbox } = userCtx(res)
    limiter.consume(`${sandbox.id}:${user.id}`)
    const { orderId } = orderParam.parse(req.params)
    await setDelivery(db, user.id, orderId, deliveryChoiceSchema.parse(req.body))
    res.status(204).end()
  })

  router.post('/:orderId/review', async (req, res) => {
    const { db, user, sandbox } = userCtx(res)
    limiter.consume(`${sandbox.id}:${user.id}`)
    const { orderId } = orderParam.parse(req.params)
    await createReview(db, user.id, orderId, createReviewSchema.parse(req.body))
    res.status(201).end()
  })

  return router
}
