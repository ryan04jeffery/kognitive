import type { ChatChannel } from '@auction-house/shared'
import { createContext, useContext, useSyncExternalStore } from 'react'

/**
 * UI state shared between the realtime listener (which counts unread messages) and the chat panel
 * and header (which show and clear them). A tiny external store keeps re-renders targeted.
 */
export interface ChatUiState {
  open: boolean
  channel: ChatChannel
  unread: Record<ChatChannel, number>
  unreadAnnouncements: number
}

export function createChatUiStore() {
  let state: ChatUiState = {
    open: false,
    channel: 'global',
    unread: { global: 0, team: 0 },
    unreadAnnouncements: 0,
  }
  const listeners = new Set<() => void>()
  const set = (next: Partial<ChatUiState>) => {
    state = { ...state, ...next }
    listeners.forEach((l) => l())
  }

  return {
    getState: () => state,
    subscribe: (listener: () => void) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    /** Opening a channel marks it read. */
    open(channel: ChatChannel = state.channel) {
      set({ open: true, channel, unread: { ...state.unread, [channel]: 0 } })
    },
    close: () => set({ open: false }),
    /** Counts a message as unread unless the user is looking at that channel right now. */
    messageArrived(channel: ChatChannel) {
      if (state.open && state.channel === channel) return
      set({ unread: { ...state.unread, [channel]: state.unread[channel] + 1 } })
    },
    announcementArrived: () => set({ unreadAnnouncements: state.unreadAnnouncements + 1 }),
    announcementsSeen: () => set({ unreadAnnouncements: 0 }),
  }
}

export type ChatUiStore = ReturnType<typeof createChatUiStore>

export const ChatUiContext = createContext<ChatUiStore | null>(null)

export function useChatUiStore() {
  const store = useContext(ChatUiContext)
  if (!store) throw new Error('useChatUiStore must be used inside <ChatUiContext.Provider>')
  return store
}

export function useChatUi<T>(select: (state: ChatUiState) => T): T {
  const store = useChatUiStore()
  return useSyncExternalStore(store.subscribe, () => select(store.getState()))
}
