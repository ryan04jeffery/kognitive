import type { ChatMessage } from '@auction-house/shared'
import { describe, expect, it } from 'vitest'
import { createChatUiStore } from './chat-ui-store'
import { groupMessages } from './queries'

const author = (id: string) => ({
  id,
  displayName: id,
  avatarColor: 'sky',
  role: 'USER' as const,
  team: null,
})
const msg = (id: string, authorId: string, minute: number): ChatMessage => ({
  id,
  channel: 'global',
  teamId: null,
  body: id,
  createdAt: new Date(Date.UTC(2026, 0, 1, 12, minute)).toISOString(),
  author: author(authorId),
})

describe('groupMessages', () => {
  it('groups consecutive messages by author within five minutes', () => {
    const groups = groupMessages([
      msg('a1', 'alice', 0),
      msg('a2', 'alice', 2),
      msg('b1', 'bruno', 3),
      msg('a3', 'alice', 4),
      msg('a4', 'alice', 12), // over five minutes later: new group
    ])
    expect(groups.map((g) => g.messages.map((m) => m.id))).toEqual([
      ['a1', 'a2'],
      ['b1'],
      ['a3'],
      ['a4'],
    ])
  })

  it('handles an empty channel', () => {
    expect(groupMessages([])).toEqual([])
  })
})

describe('chat UI store', () => {
  it('counts unread messages only for channels the user is not looking at', () => {
    const store = createChatUiStore()
    store.messageArrived('global')
    store.messageArrived('team')
    expect(store.getState().unread).toEqual({ global: 1, team: 1 })

    store.open('team')
    expect(store.getState().unread).toEqual({ global: 1, team: 0 })
    store.messageArrived('team') // visible right now
    store.messageArrived('global')
    expect(store.getState().unread).toEqual({ global: 2, team: 0 })

    store.close()
    store.messageArrived('team')
    expect(store.getState().unread.team).toBe(1)
  })

  it('tracks unseen announcements', () => {
    const store = createChatUiStore()
    store.announcementArrived()
    store.announcementArrived()
    expect(store.getState().unreadAnnouncements).toBe(2)
    store.announcementsSeen()
    expect(store.getState().unreadAnnouncements).toBe(0)
  })
})
