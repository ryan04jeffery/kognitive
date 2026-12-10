import type { ScopedDb } from '../../db/scoped'
import { notFound } from '../../http/errors'
import { toMe, toPersona, userInclude } from './users.serialize'

export async function getMe(db: ScopedDb, userId: string) {
  const user = await db.user.findUnique({ where: { id: userId }, include: userInclude })
  if (!user) throw notFound('User')
  return toMe(user)
}

/** Accounts a visitor can view the sandbox as: everyone except server-driven bots. */
export async function listPersonas(db: ScopedDb) {
  const users = await db.user.findMany({
    where: { isBot: false },
    include: userInclude,
    orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
  })
  return users.map(toPersona)
}
