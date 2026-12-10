import type { Response } from 'express'
import type { ScopedDb } from '../db/scoped'
import type { Sandbox, User } from '../generated/prisma/client'
import { unauthorized } from './errors'

/** Per-request state set by the sandbox and auth middleware. */
export interface RequestContext {
  sandbox: Sandbox
  db: ScopedDb
  user?: User
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Locals {
      ctx?: RequestContext
    }
  }
}

export function sandboxCtx(res: Response): RequestContext {
  const ctx = res.locals.ctx
  if (!ctx) throw new Error('sandboxContext middleware did not run for this route')
  return ctx
}

export function userCtx(res: Response): RequestContext & { user: User } {
  const ctx = sandboxCtx(res)
  if (!ctx.user) throw unauthorized()
  return ctx as RequestContext & { user: User }
}
