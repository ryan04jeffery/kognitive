import {
  createSessionRequestSchema,
  requestLoginCodeSchema,
  verifyLoginCodeSchema,
  type CreateSessionResponse,
} from '@kognitive/shared'
import { Router } from 'express'
import { sandboxCtx, userCtx } from '../../http/context'
import { createRateLimiter } from '../../http/rate-limit'
import { getMe, listPersonas } from '../users/users.service'
import { toMe } from '../users/users.serialize'
import { bearerToken, requireUser } from './auth.middleware'
import { requestLoginCode, verifyLoginCode } from './login-code.service'
import { createSession, endSession } from './session.service'

export const authRouter = Router()

/** Accounts available in the persona picker. */
authRouter.get('/personas', async (_req, res) => {
  res.json(await listPersonas(sandboxCtx(res).db))
})

/** Demo sign-in: start a session as one of the sandbox's personas. */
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

// Email one-time codes. Limited per sandbox+email (guessing) and per sandbox+IP (spraying).
const codeLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60_000 })
const verifyLimiter = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 })

authRouter.post('/login-codes', async (req, res) => {
  const { sandbox, db } = sandboxCtx(res)
  const { email } = requestLoginCodeSchema.parse(req.body)
  codeLimiter.consume(`${sandbox.id}:${email.toLowerCase()}`)
  codeLimiter.consume(`${sandbox.id}:ip:${req.ip}`)
  res.status(201).json(await requestLoginCode(db, email))
})

authRouter.post('/login-codes/verify', async (req, res) => {
  const { sandbox, db } = sandboxCtx(res)
  const { email, code } = verifyLoginCodeSchema.parse(req.body)
  verifyLimiter.consume(`${sandbox.id}:ip:${req.ip}`)
  const { token, user } = await verifyLoginCode(db, email, code)
  const body: CreateSessionResponse = { token, me: toMe(user) }
  res.status(201).json(body)
})
