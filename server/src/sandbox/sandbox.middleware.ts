import type { RequestHandler } from 'express'
import type { BasePrismaClient } from '../db/client'
import { scopeToSandbox } from '../db/scoped'
import { AppError } from '../http/errors'
import { getSandbox, touchSandbox } from './sandbox.service'

const TOUCH_INTERVAL_MS = 60_000

/**
 * Resolves `:sandboxId` and attaches a scoped client to the request. Everything mounted under
 * /api/s/:sandboxId can only reach that sandbox's data.
 */
export function sandboxContext(prisma: BasePrismaClient): RequestHandler {
  const lastTouched = new Map<string, number>()

  return async (req, res, next) => {
    const sandboxId = req.params.sandboxId
    const sandbox = typeof sandboxId === 'string' ? await getSandbox(prisma, sandboxId) : null
    if (!sandbox) {
      throw new AppError(404, 'SANDBOX_NOT_FOUND', 'This sandbox does not exist or has expired')
    }

    // Keep the sandbox alive while it is used, without a write on every request.
    const now = Date.now()
    if (now - (lastTouched.get(sandbox.id) ?? 0) > TOUCH_INTERVAL_MS) {
      lastTouched.set(sandbox.id, now)
      await touchSandbox(prisma, sandbox.id)
    }

    res.locals.ctx = { sandbox, db: scopeToSandbox(prisma, sandbox.id) }
    next()
  }
}
