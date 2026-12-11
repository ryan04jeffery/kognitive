import { createAnnouncementSchema } from '@auction-house/shared'
import { Router } from 'express'
import { userCtx } from '../../http/context'
import { forbidden } from '../../http/errors'
import { createRateLimiter } from '../../http/rate-limit'
import type { RealtimeBus } from '../../realtime/bus'
import { createAnnouncement, listAnnouncements } from './announcements.service'

/** Mounted under /api/s/:sandboxId/announcements, after sandbox and user middleware. */
export function createAnnouncementsRouter(bus: RealtimeBus) {
  const router = Router({ mergeParams: true })
  const limiter = createRateLimiter({ limit: 5, windowMs: 60_000 })

  router.get('/', async (_req, res) => {
    res.json(await listAnnouncements(userCtx(res).db))
  })

  router.post('/', async (req, res) => {
    const { db, user, sandbox } = userCtx(res)
    if (user.role !== 'ADMIN') throw forbidden('Only admins can send announcements')
    const input = createAnnouncementSchema.parse(req.body)
    limiter.consume(`${sandbox.id}:${user.id}`)

    const announcement = await createAnnouncement(db, user.id, input)
    bus.toSandbox(sandbox.id, 'announcement', announcement)
    res.status(201).json(announcement)
  })

  return router
}
