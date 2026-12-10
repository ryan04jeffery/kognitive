import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { addBidToDetail, mergeAuctionCore } from '@/features/auctions/cache'
import { meQueryKey, useSession } from '@/features/session/session'
import { syncServerTime } from '@/lib/clock'
import { formatAmount } from '@/lib/format'
import { connectSocket } from '@/lib/socket'

export type ConnectionState = 'connecting' | 'live' | 'offline'

/**
 * Keeps this tab's cache in sync with the sandbox over Socket.IO. Events patch cached data in place
 * (no refetch storms); a reconnect refetches everything once, in case events were missed.
 */
export function useRealtime(): ConnectionState {
  const { sandboxId, token } = useSession()
  const queryClient = useQueryClient()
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
    socket.on('auction:updated', (auction) => mergeAuctionCore(queryClient, sandboxId, auction))
    socket.on('bid:placed', ({ auction, bid }) =>
      addBidToDetail(queryClient, sandboxId, auction, bid),
    )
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
    socket.on('auction:won', (win) =>
      toast.success(`You won ${win.auctionTitle}!`, {
        description: `${formatAmount(win.amount)} KogBucks paid. Choose pickup or courier from your wins.`,
      }),
    )

    return () => {
      socket.disconnect()
    }
    // Switching persona issues a new token, which reconnects with the right private rooms.
  }, [sandboxId, token, queryClient])

  return token ? state : 'offline'
}
