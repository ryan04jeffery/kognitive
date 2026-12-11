import type {
  AdminTeam,
  AdminUser,
  CreateUserInput,
  TeamInput,
  UpdateUserInput,
} from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import { conflict, notFound } from '../../http/errors'
import { toUserRef, userInclude, type UserWithTeam } from '../users/users.serialize'

const AVATAR_COLORS = ['rose', 'orange', 'amber', 'emerald', 'teal', 'sky', 'indigo', 'violet']

const toAdminUser = (
  u: UserWithTeam & { _count: { bids: number; orders: number } },
): AdminUser => ({
  ...toUserRef(u),
  email: u.email,
  role: u.role,
  team: u.team ? { id: u.team.id, name: u.team.name, color: u.team.color } : null,
  availableBalance: u.availableBalance,
  heldBalance: u.heldBalance,
  isBot: u.isBot,
  bidCount: u._count.bids,
  winCount: u._count.orders,
  createdAt: u.createdAt.toISOString(),
})

const adminUserInclude = {
  ...userInclude,
  _count: { select: { bids: true, orders: true } },
} as const

export async function listAdminUsers(db: ScopedDb) {
  const users = await db.user.findMany({
    include: adminUserInclude,
    orderBy: [{ role: 'asc' }, { displayName: 'asc' }],
  })
  return users.map(toAdminUser)
}

const getAdminUser = async (db: ScopedDb, id: string) =>
  toAdminUser(await db.user.findUniqueOrThrow({ where: { id }, include: adminUserInclude }))

const assertTeam = async (db: ScopedDb, teamId: string | null | undefined) => {
  if (!teamId) return
  const team = await db.team.findUnique({ where: { id: teamId }, select: { id: true } })
  if (!team) throw notFound('Team')
}

export async function createUser(db: ScopedDb, input: CreateUserInput) {
  await assertTeam(db, input.teamId)
  const sandboxId = db.$sandboxId
  const count = await db.user.count()
  const user = await db.$transaction(async (tx) => {
    const created = await tx.user.create({
      data: {
        sandboxId,
        displayName: input.displayName,
        email: input.email.toLowerCase(),
        role: input.role,
        teamId: input.teamId,
        availableBalance: input.availableBalance,
        avatarColor: AVATAR_COLORS[count % AVATAR_COLORS.length]!,
      },
    })
    if (input.availableBalance > 0) {
      await tx.ledgerEntry.create({
        data: { sandboxId, userId: created.id, type: 'GRANT', amount: input.availableBalance },
      })
    }
    return created
  })
  return getAdminUser(db, user.id)
}

export interface UserUpdateResult {
  user: AdminUser
  /** Set when the user's team changed, so their live connections can move rooms. */
  teamMove: { from: string | null; to: string | null } | null
}

export async function updateUser(
  db: ScopedDb,
  actorId: string,
  userId: string,
  input: UpdateUserInput,
): Promise<UserUpdateResult> {
  const user = await db.user.findUnique({ where: { id: userId } })
  if (!user) throw notFound('User')
  if (input.role === 'USER' && user.role === 'ADMIN') {
    if (userId === actorId) throw conflict('You cannot remove your own admin role')
    const admins = await db.user.count({ where: { role: 'ADMIN' } })
    if (admins <= 1) throw conflict('A sandbox needs at least one admin')
  }
  await assertTeam(db, input.teamId)

  await db.user.update({
    where: { id: userId },
    data: {
      displayName: input.displayName,
      email: input.email?.toLowerCase(),
      role: input.role,
      teamId: input.teamId,
    },
  })
  const teamChanged = input.teamId !== undefined && input.teamId !== user.teamId
  return {
    user: await getAdminUser(db, userId),
    teamMove: teamChanged ? { from: user.teamId, to: input.teamId ?? null } : null,
  }
}

/**
 * Sets a user's available balance. The difference is written to the ledger as a signed ADJUST so
 * the books still reconcile; the conditional update stops it from racing a bid.
 */
export async function setAvailableBalance(db: ScopedDb, userId: string, target: number) {
  const sandboxId = db.$sandboxId
  return db.$transaction(async (tx) => {
    const user = await tx.user.findUnique({ where: { id: userId } })
    if (!user) throw notFound('User')
    const delta = target - user.availableBalance
    if (delta !== 0) {
      const { count } = await tx.user.updateMany({
        where: { id: userId, availableBalance: user.availableBalance },
        data: { availableBalance: target },
      })
      if (count !== 1) throw conflict('Their balance just changed. Try again.')
      await tx.ledgerEntry.create({ data: { sandboxId, userId, type: 'ADJUST', amount: delta } })
    }
    return { availableBalance: target, heldBalance: user.heldBalance }
  })
}

// ─────────────────────────────────────────────────────────────── teams

const toAdminTeam = (t: {
  id: string
  name: string
  color: string
  createdAt: Date
  members: { id: string; displayName: string; avatarColor: string }[]
}): AdminTeam => ({
  id: t.id,
  name: t.name,
  color: t.color,
  createdAt: t.createdAt.toISOString(),
  members: t.members.map(toUserRef),
})

const teamInclude = {
  members: {
    select: { id: true, displayName: true, avatarColor: true },
    orderBy: { displayName: 'asc' },
  },
} as const

export async function listTeams(db: ScopedDb) {
  const teams = await db.team.findMany({ include: teamInclude, orderBy: { name: 'asc' } })
  return teams.map(toAdminTeam)
}

export async function createTeam(db: ScopedDb, input: TeamInput) {
  const team = await db.team.create({
    data: { sandboxId: db.$sandboxId, ...input },
    include: teamInclude,
  })
  return toAdminTeam(team)
}

export async function updateTeam(db: ScopedDb, teamId: string, input: Partial<TeamInput>) {
  const exists = await db.team.findUnique({ where: { id: teamId }, select: { id: true } })
  if (!exists) throw notFound('Team')
  const team = await db.team.update({ where: { id: teamId }, data: input, include: teamInclude })
  return toAdminTeam(team)
}

/**
 * Deletes a team that has no auctions; its members become team-less and its chat history goes
 * with it.
 */
export async function deleteTeam(db: ScopedDb, teamId: string) {
  const team = await db.team.findUnique({ where: { id: teamId }, include: teamInclude })
  if (!team) throw notFound('Team')
  const auctions = await db.auction.count({ where: { teamId } })
  if (auctions > 0)
    throw conflict(
      `${team.name} has ${auctions} ${auctions === 1 ? 'auction' : 'auctions'}, so it can't be deleted`,
    )
  await db.team.delete({ where: { id: teamId } })
  return { memberIds: team.members.map((m) => m.id) }
}
