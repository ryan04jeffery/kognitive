import type { RequestHandler } from 'express'
import { userCtx } from '../../http/context'
import { forbidden } from '../../http/errors'

/** Runs after requireUser: only admins of this sandbox get through. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (userCtx(res).user.role !== 'ADMIN') throw forbidden('This area is for admins')
  next()
}
