import { createHash, randomBytes } from 'node:crypto'
import type { ScopedDb } from '../../db/scoped'
import { AppError } from '../../http/errors'
import { userInclude } from '../users/users.serialize'

export const SESSION_TTL_MS = 24 * 60 * 60 * 1000

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

/**
 * Starts a session as the given user. Tokens are random 256-bit values; only their SHA-256 is
 * stored, so a database leak does not leak usable sessions.
 *
 * Sessions are held per browser tab (the client keeps the token in sessionStorage and sends it as
 * a bearer token), which is what lets two tabs act as two different users in the same sandbox.
 */
export async function createSession(db: ScopedDb, userId: string, now = new Date()) {
  const user = await db.user.findUnique({ where: { id: userId }, include: userInclude })
  if (!user || user.isBot) throw new AppError(404, 'NOT_FOUND', 'That account does not exist')

  const token = randomBytes(32).toString('base64url')
  await db.session.create({
    data: {
      sandboxId: db.$sandboxId,
      userId: user.id,
      tokenHash: hashToken(token),
      expiresAt: new Date(now.getTime() + SESSION_TTL_MS),
    },
  })
  return { token, user }
}

/** Returns the session's user, or null if the token is unknown, expired or from another sandbox. */
export async function resolveSession(db: ScopedDb, token: string, now = new Date()) {
  const session = await db.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: { user: { include: userInclude } },
  })
  if (!session || session.expiresAt <= now) return null
  return session.user
}

export async function endSession(db: ScopedDb, token: string) {
  await db.session.deleteMany({ where: { tokenHash: hashToken(token) } })
}
