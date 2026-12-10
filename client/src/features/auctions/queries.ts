import type {
  AuctionDetail,
  AuctionSort,
  AuctionSummary,
  AuctionView,
  PlaceBidResponse,
} from '@kognitive/shared'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { meQueryKey, useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'
import { addBidToDetail, auctionKeys } from './cache'

export interface AuctionListParams {
  view: AuctionView
  sort: AuctionSort
  q: string
}

export function useAuctions(params: AuctionListParams) {
  const { sandboxId, token } = useSignedInSession()
  return useQuery({
    queryKey: auctionKeys.list(sandboxId, params),
    placeholderData: keepPreviousData,
    queryFn: ({ signal }) => {
      const search = new URLSearchParams({ view: params.view, sort: params.sort })
      if (params.q.trim()) search.set('q', params.q.trim())
      return api<AuctionSummary[]>(sandboxPath(sandboxId, `/auctions?${search}`), { token, signal })
    },
  })
}

export function useAuction(auctionId: string) {
  const { sandboxId, token } = useSignedInSession()
  return useQuery({
    queryKey: auctionKeys.detail(sandboxId, auctionId),
    queryFn: ({ signal }) =>
      api<AuctionDetail>(sandboxPath(sandboxId, `/auctions/${auctionId}`), { token, signal }),
  })
}

export function usePlaceBid(auctionId: string) {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (expectedAmount: number) =>
      api<PlaceBidResponse>(sandboxPath(sandboxId, `/auctions/${auctionId}/bids`), {
        method: 'POST',
        token,
        body: { expectedAmount },
      }),
    onSuccess: ({ auction, bid, balance }) => {
      addBidToDetail(queryClient, sandboxId, auction, bid)
      queryClient.setQueryData(meQueryKey(sandboxId), (me: object | undefined) =>
        me ? { ...me, ...balance } : me,
      )
    },
    onError: () => {
      // Whatever went wrong, the balance or price we showed may be stale.
      void queryClient.invalidateQueries({ queryKey: meQueryKey(sandboxId) })
      void queryClient.invalidateQueries({ queryKey: auctionKeys.detail(sandboxId, auctionId) })
    },
  })
}

type Marker = 'favourite' | 'wishlist'
const markerField = { favourite: 'isFavourite', wishlist: 'isWishlisted' } as const

/** Optimistically toggles a favourite / wishlist flag, rolling back on failure. */
export function useToggleMarker(marker: Marker) {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  const field = markerField[marker]

  const apply = (auctionId: string, on: boolean) => {
    queryClient.setQueriesData<AuctionSummary[]>(
      { queryKey: auctionKeys.lists(sandboxId) },
      (list) => list?.map((a) => (a.id === auctionId ? { ...a, [field]: on } : a)),
    )
    queryClient.setQueryData<AuctionDetail>(auctionKeys.detail(sandboxId, auctionId), (d) =>
      d ? { ...d, [field]: on } : d,
    )
  }

  return useMutation({
    mutationFn: ({ auctionId, on }: { auctionId: string; on: boolean }) =>
      api(sandboxPath(sandboxId, `/auctions/${auctionId}/${marker}`), {
        method: on ? 'PUT' : 'DELETE',
        token,
      }),
    onMutate: ({ auctionId, on }) => apply(auctionId, on),
    onError: (_error, { auctionId, on }) => apply(auctionId, !on),
    onSettled: () => {
      // The Favourites / Wishlist tabs need re-filtering.
      void queryClient.invalidateQueries({ queryKey: auctionKeys.lists(sandboxId) })
    },
  })
}
