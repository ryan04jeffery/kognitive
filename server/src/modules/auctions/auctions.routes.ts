import { placeBidRequestSchema } from '@kognitive/shared'
import { Router } from 'express'
import { z } from 'zod'
import { userCtx } from '../../http/context'
import type { RealtimeBus } from '../../realtime/bus'
import { getAuctionDetail, listAuctions, setMarker } from './auctions.service'
import { placeBid, publishBid } from './bidding.service'

const idParam = z.object({ auctionId: z.string().min(1).max(40) })

/** Mounted under /api/s/:sandboxId/auctions, after sandbox and user middleware. */
export function createAuctionsRouter(bus: RealtimeBus) {
  const router = Router({ mergeParams: true })

  router.get('/', async (req, res) => {
    const { db, user } = userCtx(res)
    res.json(await listAuctions(db, user.id, req.query as Record<string, string>))
  })

  router.get('/:auctionId', async (req, res) => {
    const { db, user } = userCtx(res)
    const { auctionId } = idParam.parse(req.params)
    res.json(await getAuctionDetail(db, user.id, auctionId))
  })

  router.post('/:auctionId/bids', async (req, res) => {
    const { db, user, sandbox } = userCtx(res)
    const { auctionId } = idParam.parse(req.params)
    const { expectedAmount } = placeBidRequestSchema.parse(req.body)

    const outcome = await placeBid(db, { auctionId, userId: user.id, expectedAmount })
    publishBid(bus, sandbox.id, user.id, outcome)
    res.status(201).json(outcome.response)
  })

  for (const [path, marker] of [
    ['favourite', 'favourite'],
    ['wishlist', 'wishlistItem'],
  ] as const) {
    router.put(`/:auctionId/${path}`, async (req, res) => {
      const { db, user } = userCtx(res)
      await setMarker(db, marker, user.id, idParam.parse(req.params).auctionId, true)
      res.status(204).end()
    })
    router.delete(`/:auctionId/${path}`, async (req, res) => {
      const { db, user } = userCtx(res)
      await setMarker(db, marker, user.id, idParam.parse(req.params).auctionId, false)
      res.status(204).end()
    })
  }

  return router
}
