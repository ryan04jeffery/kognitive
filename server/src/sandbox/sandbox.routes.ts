import { createSandboxRequestSchema } from '@kognitive/shared'
import { Router } from 'express'
import type { BasePrismaClient } from '../db/client'
import { createSandbox } from './sandbox.service'

/** Sandbox creation. Rate limits, the active-sandbox cap and the cookie arrive with the landing page. */
export function createSandboxRouter(prisma: BasePrismaClient) {
  const router = Router()
  router.post('/', async (req, res) => {
    const { kind } = createSandboxRequestSchema.parse(req.body)
    const sandbox = await createSandbox(prisma, { kind })
    res.status(201).json({ sandboxId: sandbox.id })
  })
  return router
}
