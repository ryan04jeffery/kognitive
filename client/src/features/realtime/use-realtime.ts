import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import { prependAnnouncement } from '@/features/announcements/queries'
import { adminKeys } from '@/features/admin/queries'
import { useMoveToSandbox } from '@/features/demo/queries'
import { addBidToDetail, auctionKeys, mergeAuctionCore } from '@/features/auctions/cache'
import type { ChatUiStore } from '@/features/chat/chat-ui-store'
import { appendChatMessage } from '@/features/chat/queries'
import { meQueryKey, useSession } from '@/features/session/session'
import { syncServerTime } from '@/lib/clock'
import { formatAmount } from '@/lib/format'
import { connectSocket } from '@/lib/socket'

export type ConnectionState = 'connecting' | 'live' | 'offline'

/**
 * Keeps this tab's cache in sync with the sandbox over Socket.IO. Events patch cached data in place
 * (no refetch storms); a reconnect refetches everything once, in case events were missed.
 */
export function useRealtime(chatUi: ChatUiStore): ConnectionState {
  const { sandboxId, token, me } = useSession()
  // Read through a ref: `me` changes on every balance update and must not reconnect the socket.
  const meId = useRef(me?.id)
  useEffect(() => {
    meId.current = me?.id
  }, [me?.id])
  const queryClient = useQueryClient()
  // Navigation helper through a ref, so it never reconnects the socket.
  const moveTo = useMoveToSandbox()
  const moveToSandbox = useRef(moveTo)
  useEffect(() => {
    moveToSandbox.current = moveTo
  }, [moveTo])
  const [state, setState] = useState<ConnectionState>('connecting')

  useEffect(() => {
    if (!token) return
    const socket = connectSocket({ sandboxId, token })
    let hasConnected = false

    socket.on('connect', () => {
      setState('live')
      if (hasConnected) void queryClient.invalidateQueries()
      hasConnected = true
    })
    socket.on('disconnect', () => setState('offline'))
    socket.on('connect_error', () => setState('offline'))

    socket.on('hello', ({ serverTime }) => syncServerTime(serverTime))
    // Admin views are invalidated (not patched): they only refetch while one is on screen.
    const refreshAdmin = () =>
      void queryClient.invalidateQueries({ queryKey: adminKeys.all(sandboxId) })
    const refreshLists = () => {
      void queryClient.invalidateQueries({ queryKey: auctionKeys.lists(sandboxId) })
      refreshAdmin()
    }
    socket.on('auction:updated', (auction) => {
      mergeAuctionCore(queryClient, sandboxId, auction)
      refreshAdmin()
    })
    socket.on('bid:placed', ({ auction, bid }) => {
      addBidToDetail(queryClient, sandboxId, auction, bid)
      refreshAdmin()
    })
    socket.on('auction:created', refreshLists)
    socket.on('auction:deleted', ({ auctionId }) => {
      queryClient.removeQueries({ queryKey: auctionKeys.detail(sandboxId, auctionId) })
      refreshLists()
    })
    socket.on('sandbox:changed', () => void queryClient.invalidateQueries())
    socket.on('sandbox:reset', ({ sandboxId: next }) => {
      toast.info('This sandbox was reset', { description: 'Moving you to the fresh one.' })
      moveToSandbox.current(next)
    })
    socket.on('profile:updated', () => {
      // Team or role changed: refresh who we are and the team chat we can see.
      void queryClient.invalidateQueries({ queryKey: meQueryKey(sandboxId) })
      void queryClient.invalidateQueries({ queryKey: ['chat', sandboxId] })
    })
    socket.on('balance:updated', (balance) =>
      queryClient.setQueryData(meQueryKey(sandboxId), (current: object | undefined) =>
        current ? { ...current, ...balance } : current,
      ),
    )
    socket.on('outbid', (notice) =>
      toast.warning(`Outbid on ${notice.auctionTitle}`, {
        description: `${notice.by.displayName} bid ${formatAmount(notice.newAmount)}. Your ${formatAmount(notice.released)} KogBucks are available again.`,
      }),
    )
    socket.on('auction:won', (win) => {
      void queryClient.invalidateQueries({ queryKey: ['wins', sandboxId] })
      toast.success(`You won ${win.auctionTitle}!`, {
        description: `${formatAmount(win.amount)} KogBucks paid. Choose pickup or courier from your wins.`,
      })
    })

    socket.on('chat:message', (message) => {
      appendChatMessage(queryClient, sandboxId, message)
      if (message.author.id !== meId.current) chatUi.messageArrived(message.channel)
    })
    socket.on('announcement', (announcement) => {
      prependAnnouncement(queryClient, sandboxId, announcement)
      if (announcement.author.id === meId.current) return
      chatUi.announcementArrived()
      toast.info(announcement.title, { description: announcement.body, duration: 10_000 })
    })

    return () => {
      socket.disconnect()
    }
    // Switching persona issues a new token, which reconnects with the right private rooms.
  }, [sandboxId, token, queryClient, chatUi])

  return token ? state : 'offline'
}
