import { createHash, randomInt, timingSafeEqual } from 'node:crypto'
import {
  LOGIN_CODE_MAX_ATTEMPTS,
  LOGIN_CODE_TTL_MS,
  type RequestLoginCodeResponse,
} from '@kognitive/shared'
import type { ScopedDb } from '../../db/scoped'
import { AppError } from '../../http/errors'
import { createSession } from './session.service'

/**
 * Email one-time codes, as in the original app. Codes are 6 random digits, stored only as a hash,
 * valid for 10 minutes, single use, and limited to 5 guesses. Requesting a new code voids older
 * ones. The demo has no mail server, so the code comes back in the response for the UI's "demo
 * inbox"; a real deployment would email it and return `demoCode: null`.
 */

const hashCode = (userId: string, code: string) =>
  createHash('sha256').update(`${userId}:${code}`).digest()

const invalid = () =>
  new AppError(400, 'INVALID_CODE', 'That code is wrong or has expired. Request a new one.')

const findUser = (db: ScopedDb, email: string) =>
  db.user.findFirst({ where: { email: email.trim().toLowerCase(), isBot: false } })

export async function requestLoginCode(
  db: ScopedDb,
  email: string,
  now = new Date(),
): Promise<RequestLoginCodeResponse> {
  const expiresAt = new Date(now.getTime() + LOGIN_CODE_TTL_MS)
  const user = await findUser(db, email)
  // Same shape either way, so the endpoint does not reveal which emails exist.
  if (!user) return { demoCode: null, expiresAt: expiresAt.toISOString() }

  const code = String(randomInt(0, 1_000_000)).padStart(6, '0')
  await db.$transaction(async (tx) => {
    await tx.loginCode.deleteMany({ where: { userId: user.id, consumedAt: null } })
    await tx.loginCode.create({
      data: {
        sandboxId: db.$sandboxId,
        userId: user.id,
        codeHash: hashCode(user.id, code).toString('hex'),
        expiresAt,
        createdAt: now,
      },
    })
  })
  return { demoCode: code, expiresAt: expiresAt.toISOString() }
}

export async function verifyLoginCode(db: ScopedDb, email: string, code: string, now = new Date()) {
  const user = await findUser(db, email)
  if (!user) throw invalid()
  const pending = await db.loginCode.findFirst({
    where: { userId: user.id, consumedAt: null, expiresAt: { gt: now } },
    orderBy: { createdAt: 'desc' },
  })
  if (!pending) throw invalid()
  if (pending.attempts >= LOGIN_CODE_MAX_ATTEMPTS) {
    throw new AppError(429, 'TOO_MANY_ATTEMPTS', 'Too many wrong guesses. Request a new code.')
  }

  const matches = timingSafeEqual(hashCode(user.id, code), Buffer.from(pending.codeHash, 'hex'))
  if (!matches) {
    await db.loginCode.update({ where: { id: pending.id }, data: { attempts: { increment: 1 } } })
    throw invalid()
  }

  // Conditional consume: two simultaneous verifications cannot both succeed.
  const { count } = await db.loginCode.updateMany({
    where: { id: pending.id, consumedAt: null },
    data: { consumedAt: now },
  })
  if (count !== 1) throw invalid()
  return createSession(db, user.id, now)
}
