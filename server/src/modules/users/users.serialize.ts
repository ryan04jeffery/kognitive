import type { Me, Persona, TeamRef, UserRef } from '@auction-house/shared'
import type { Team, User } from '../../generated/prisma/client'

export const userInclude = { team: true } as const
export type UserWithTeam = User & { team: Team | null }

export const toUserRef = (user: Pick<User, 'id' | 'displayName' | 'avatarColor'>): UserRef => ({
  id: user.id,
  displayName: user.displayName,
  avatarColor: user.avatarColor,
})

const toTeamRef = (team: Team | null): TeamRef | null =>
  team ? { id: team.id, name: team.name, color: team.color } : null

export const toPersona = (user: UserWithTeam): Persona => ({
  ...toUserRef(user),
  role: user.role,
  email: user.email,
  team: toTeamRef(user.team),
})

export const toMe = (user: UserWithTeam): Me => ({
  ...toPersona(user),
  availableBalance: user.availableBalance,
  heldBalance: user.heldBalance,
})
