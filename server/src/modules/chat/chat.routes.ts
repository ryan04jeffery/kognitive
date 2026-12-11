import {
  chatChannelSchema,
  chatHistoryQuerySchema,
  sendChatMessageSchema,
} from '@auction-house/shared'
import { Router } from 'express'
import { z } from 'zod'
import { userCtx } from '../../http/context'
import { createRateLimiter } from '../../http/rate-limit'
import type { RealtimeBus } from '../../realtime/bus'
import { getChatHistory, postChatMessage } from './chat.service'

const channelParam = z.object({ channel: chatChannelSchema })

/** Mounted under /api/s/:sandboxId/chat, after sandbox and user middleware. */
export function createChatRouter(bus: RealtimeBus) {
  const router = Router({ mergeParams: true })
  // Per user: a burst of 5 messages, then roughly one every 2 seconds.
  const limiter = createRateLimiter({ limit: 5, windowMs: 10_000 })

  router.get('/:channel', async (req, res) => {
    const { db, user } = userCtx(res)
    const { channel } = channelParam.parse(req.params)
    const query = chatHistoryQuerySchema.parse(req.query)
    res.json(await getChatHistory(db, user, channel, query))
  })

  router.post('/:channel', async (req, res) => {
    const { db, user, sandbox } = userCtx(res)
    const { channel } = channelParam.parse(req.params)
    const { body } = sendChatMessageSchema.parse(req.body)
    limiter.consume(`${sandbox.id}:${user.id}`)

    const message = await postChatMessage(db, user, channel, body)
    if (message.teamId) bus.toTeam(sandbox.id, message.teamId, 'chat:message', message)
    else bus.toSandbox(sandbox.id, 'chat:message', message)
    res.status(201).json(message)
  })

  return router
}
