import { fastForwardSchema, setBotsSchema } from '@auction-house/shared'
import { Router } from 'express'
import type { BasePrismaClient } from '../db/client'
import { sandboxCtx, userCtx } from '../http/context'
import { createRateLimiter } from '../http/rate-limit'
import type { RealtimeBus } from '../realtime/bus'
import type { DemoConfig } from './demo-config'
import { fastForward, resetSandbox, setBotsEnabled, toSandboxInfo } from './demo.service'
import { setSandboxCookie } from './sandbox-cookie'

/**
 * Mounted at /api/s/:sandboxId/demo, after the user middleware. Any signed-in persona can use the
 * demo controls: the whole sandbox belongs to the visitor.
 */
export function createDemoRouter(prisma: BasePrismaClient, bus: RealtimeBus, config: DemoConfig) {
  const router = Router({ mergeParams: true })
  const timeLimiter = createRateLimiter({ limit: 20, windowMs: 60_000 })
  const resetLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 })

  router.get('/', (_req, res) => {
    res.json(toSandboxInfo(sandboxCtx(res).sandbox))
  })

  router.post('/fast-forward', async (req, res) => {
    const { sandbox } = userCtx(res)
    timeLimiter.consume(sandbox.id)
    const result = await fastForward(prisma, sandbox.id, fastForwardSchema.parse(req.body))
    // The scheduler (1s tick) opens and settles whatever is now due; clients refetch times.
    bus.toSandbox(sandbox.id, 'sandbox:changed')
    res.json(result)
  })

  router.put('/bots', async (req, res) => {
    const { sandbox } = userCtx(res)
    timeLimiter.consume(sandbox.id)
    const { enabled } = setBotsSchema.parse(req.body)
    const updated = await setBotsEnabled(prisma, sandbox.id, enabled)
    bus.toSandbox(sandbox.id, 'sandbox:changed')
    res.json(toSandboxInfo(updated))
  })

  router.post('/reset', async (_req, res) => {
    const { sandbox } = userCtx(res)
    resetLimiter.consume(sandbox.id)
    const fresh = await resetSandbox(prisma, sandbox)
    // Other open tabs follow along to the new sandbox.
    bus.toSandbox(sandbox.id, 'sandbox:reset', { sandboxId: fresh.id })
    setSandboxCookie(res, fresh.id, config.secureCookies)
    res.status(201).json({ sandboxId: fresh.id })
  })

  return router
}
