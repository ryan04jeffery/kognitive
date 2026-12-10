import { createSessionRequestSchema, type CreateSessionResponse } from '@kognitive/shared'
import { Router } from 'express'
import { sandboxCtx, userCtx } from '../../http/context'
import { getMe, listPersonas } from '../users/users.service'
import { toMe } from '../users/users.serialize'
import { bearerToken, requireUser } from './auth.middleware'
import { createSession, endSession } from './session.service'

export const authRouter = Router()

/** Accounts available in the persona picker. */
authRouter.get('/personas', async (_req, res) => {
  res.json(await listPersonas(sandboxCtx(res).db))
})

/**
 * Demo sign-in: start a session as one of the sandbox's personas. (The email one-time-code flow
 * from the original app is added alongside the landing page.)
 */
authRouter.post('/session', async (req, res) => {
  const { userId } = createSessionRequestSchema.parse(req.body)
  const { token, user } = await createSession(sandboxCtx(res).db, userId)
  const body: CreateSessionResponse = { token, me: toMe(user) }
  res.status(201).json(body)
})

authRouter.delete('/session', requireUser, async (req, res) => {
  const token = bearerToken(req)
  if (token) await endSession(sandboxCtx(res).db, token)
  res.status(204).end()
})

authRouter.get('/me', requireUser, async (_req, res) => {
  const { db, user } = userCtx(res)
  res.json(await getMe(db, user.id))
})
