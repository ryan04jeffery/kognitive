import type { ChatChannel, ChatMessage, ChatPage } from '@auction-house/shared'
import type { ScopedDb } from '../../db/scoped'
import type { Prisma, User } from '../../generated/prisma/client'
import { AppError, notFound } from '../../http/errors'
import { toUserRef } from '../users/users.serialize'

const authorInclude = { user: { include: { team: true } } } as const
type MessageRow = Prisma.ChatMessageGetPayload<{ include: typeof authorInclude }>

export const toChatMessage = (m: MessageRow): ChatMessage => ({
  id: m.id,
  channel: m.channel === 'GLOBAL' ? 'global' : 'team',
  teamId: m.teamId,
  body: m.body,
  createdAt: m.createdAt.toISOString(),
  author: {
    ...toUserRef(m.user),
    role: m.user.role,
    team: m.user.team
      ? { id: m.user.team.id, name: m.user.team.name, color: m.user.team.color }
      : null,
  },
})

/** Which stored channel a user means: the global channel, or their own team's channel. */
function resolveChannel(user: Pick<User, 'teamId'>, channel: ChatChannel) {
  if (channel === 'global') return { channel: 'GLOBAL' as const, teamId: null }
  if (!user.teamId) {
    throw new AppError(403, 'NO_TEAM', 'You are not in a team, so there is no team chat to join')
  }
  return { channel: 'TEAM' as const, teamId: user.teamId }
}

/**
 * A page of history, newest page first. Cursor pagination by (createdAt, id) so pages never skip
 * or repeat messages even when several share a timestamp.
 */
export async function getChatHistory(
  db: ScopedDb,
  user: Pick<User, 'teamId'>,
  channel: ChatChannel,
  { before, limit }: { before?: string; limit: number },
): Promise<ChatPage> {
  const where = resolveChannel(user, channel)

  let cursorFilter: Prisma.ChatMessageWhereInput = {}
  if (before) {
    const cursor = await db.chatMessage.findFirst({ where: { id: before, ...where } })
    if (!cursor) throw notFound('Message')
    cursorFilter = {
      OR: [
        { createdAt: { lt: cursor.createdAt } },
        { createdAt: cursor.createdAt, id: { lt: cursor.id } },
      ],
    }
  }

  const rows = await db.chatMessage.findMany({
    where: { ...where, ...cursorFilter },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
    take: limit + 1,
    include: authorInclude,
  })
  const hasMore = rows.length > limit
  const page = rows.slice(0, limit)
  return {
    messages: page.reverse().map(toChatMessage),
    nextCursor: hasMore ? (page[0]?.id ?? null) : null,
  }
}

export async function postChatMessage(
  db: ScopedDb,
  user: Pick<User, 'id' | 'teamId'>,
  channel: ChatChannel,
  body: string,
  now = new Date(),
) {
  const target = resolveChannel(user, channel)
  const row = await db.chatMessage.create({
    data: { sandboxId: db.$sandboxId, userId: user.id, body, createdAt: now, ...target },
    include: authorInclude,
  })
  return toChatMessage(row)
}
