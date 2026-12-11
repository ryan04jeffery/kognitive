import type { AuctionCore, AuctionDetail, AuctionSummary, BidView } from '@auction-house/shared'
import type { QueryClient } from '@tanstack/react-query'

/** Query keys for auction data; everything is namespaced by sandbox. */
export const auctionKeys = {
  all: (sandboxId: string) => ['auctions', sandboxId] as const,
  lists: (sandboxId: string) => ['auctions', sandboxId, 'list'] as const,
  list: (sandboxId: string, params: object) => ['auctions', sandboxId, 'list', params] as const,
  detail: (sandboxId: string, id: string) => ['auctions', sandboxId, 'detail', id] as const,
}

/**
 * Merges a broadcast auction (viewer-independent fields) into every cached list and the detail
 * page, keeping the viewer's own flags (favourite / wishlist).
 */
export function mergeAuctionCore(queryClient: QueryClient, sandboxId: string, core: AuctionCore) {
  let statusChanged = false
  queryClient.setQueriesData<AuctionSummary[]>({ queryKey: auctionKeys.lists(sandboxId) }, (list) =>
    list?.map((a) => {
      if (a.id !== core.id) return a
      if (a.status !== core.status) statusChanged = true
      return { ...a, ...core }
    }),
  )
  queryClient.setQueryData<AuctionDetail>(auctionKeys.detail(sandboxId, core.id), (detail) =>
    detail ? { ...detail, ...core } : detail,
  )
  // Moving between Live / Upcoming / Ended changes which lists it belongs to.
  if (statusChanged) {
    void queryClient.invalidateQueries({ queryKey: auctionKeys.lists(sandboxId) })
  }
}

/** Adds a new bid to the detail page's history, marking the previous leader as outbid. */
export function addBidToDetail(
  queryClient: QueryClient,
  sandboxId: string,
  auction: AuctionCore,
  bid: BidView,
) {
  queryClient.setQueryData<AuctionDetail>(auctionKeys.detail(sandboxId, auction.id), (detail) => {
    if (!detail || detail.bids.some((b) => b.id === bid.id)) return detail
    return {
      ...detail,
      ...auction,
      bids: [
        bid,
        ...detail.bids.map((b) =>
          b.status === 'LEADING' ? { ...b, status: 'OUTBID' as const } : b,
        ),
      ],
    }
  })
  mergeAuctionCore(queryClient, sandboxId, auction)
}
