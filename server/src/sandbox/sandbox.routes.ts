import { createSandboxRequestSchema } from '@auction-house/shared'
import { Router } from 'express'
import type { BasePrismaClient } from '../db/client'
import type { DemoConfig } from './demo-config'
import { createVisitorSandbox, toSandboxInfo } from './demo.service'
import { clearSandboxCookie, readSandboxCookie, setSandboxCookie } from './sandbox-cookie'
import { getSandbox } from './sandbox.service'

/** Mounted at /api/sandboxes: create a sandbox, or find the one this browser used last. */
export function createSandboxRouter(prisma: BasePrismaClient, config: DemoConfig) {
  const router = Router()

  router.post('/', async (req, res) => {
    const { kind } = createSandboxRequestSchema.parse(req.body)
    const sandbox = await createVisitorSandbox(prisma, config, { kind, ip: req.ip ?? 'unknown' })
    setSandboxCookie(res, sandbox.id, config.secureCookies)
    res.status(201).json({ sandboxId: sandbox.id })
  })

  router.get('/current', async (req, res) => {
    const sandboxId = readSandboxCookie(req)
    const sandbox = sandboxId ? await getSandbox(prisma, sandboxId) : null
    if (!sandbox) {
      if (sandboxId) clearSandboxCookie(res, config.secureCookies)
      res.status(204).end()
      return
    }
    res.json(toSandboxInfo(sandbox))
  })

  return router
}
