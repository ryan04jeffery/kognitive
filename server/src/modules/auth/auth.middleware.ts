import type { Request, RequestHandler } from 'express'
import { sandboxCtx } from '../../http/context'
import { unauthorized } from '../../http/errors'
import { resolveSession } from './session.service'

export const bearerToken = (req: Request) => {
  const header = req.get('authorization') ?? ''
  const [scheme, token] = header.split(' ')
  return scheme?.toLowerCase() === 'bearer' && token ? token : null
}

/** Requires a valid session for the current sandbox and attaches the user to the context. */
export const requireUser: RequestHandler = async (req, res, next) => {
  const ctx = sandboxCtx(res)
  const token = bearerToken(req)
  const user = token ? await resolveSession(ctx.db, token) : null
  if (!user) throw unauthorized()
  ctx.user = user
  next()
}
