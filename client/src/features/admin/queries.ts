import type {
  AdminAuction,
  AdminTeam,
  AdminUser,
  Analytics,
  AuctionResolution,
  Balance,
  ReviewStatus,
  ReviewView,
} from '@auction-house/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { auctionKeys } from '@/features/auctions/cache'
import { meQueryKey, useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'

export const adminKeys = {
  all: (sandboxId: string) => ['admin', sandboxId] as const,
  analytics: (sandboxId: string) => ['admin', sandboxId, 'analytics'] as const,
  auctions: (sandboxId: string, resolution?: AuctionResolution) =>
    ['admin', sandboxId, 'auctions', resolution ?? 'all'] as const,
  users: (sandboxId: string) => ['admin', sandboxId, 'users'] as const,
  teams: (sandboxId: string) => ['admin', sandboxId, 'teams'] as const,
  reviews: (sandboxId: string, status?: ReviewStatus) =>
    ['admin', sandboxId, 'reviews', status ?? 'all'] as const,
}

function useAdminQuery<T>(key: readonly unknown[], path: string, refetchInterval?: number) {
  const { sandboxId, token } = useSignedInSession()
  return useQuery({
    queryKey: key,
    queryFn: ({ signal }) => api<T>(sandboxPath(sandboxId, `/admin${path}`), { token, signal }),
    refetchInterval,
  })
}

export function useAnalytics() {
  const { sandboxId } = useSignedInSession()
  // Sockets invalidate this on bids; the interval keeps the hourly buckets rolling on a quiet page.
  return useAdminQuery<Analytics>(adminKeys.analytics(sandboxId), '/analytics', 60_000)
}

export function useAdminAuctions(resolution?: AuctionResolution) {
  const { sandboxId } = useSignedInSession()
  return useAdminQuery<AdminAuction[]>(
    adminKeys.auctions(sandboxId, resolution),
    resolution ? `/auctions?resolution=${resolution}` : '/auctions',
  )
}

export function useAdminUsers() {
  const { sandboxId } = useSignedInSession()
  return useAdminQuery<AdminUser[]>(adminKeys.users(sandboxId), '/users')
}

export function useTeams() {
  const { sandboxId } = useSignedInSession()
  return useAdminQuery<AdminTeam[]>(adminKeys.teams(sandboxId), '/teams')
}

export function useReviews(status?: ReviewStatus) {
  const { sandboxId } = useSignedInSession()
  return useAdminQuery<ReviewView[]>(
    adminKeys.reviews(sandboxId, status),
    status ? `/reviews?status=${status}` : '/reviews',
  )
}

type Method = 'POST' | 'PUT' | 'PATCH' | 'DELETE'

/**
 * Every admin write: call the API, then refresh admin data, auction lists and the signed-in user
 * (an admin may have edited themselves). Errors surface as a toast unless the caller handles them.
 */
export function useAdminMutation<TVars, TResult = unknown>(
  request: (vars: TVars) => { method: Method; path: string; body?: unknown },
  {
    success,
    inlineErrors = false,
  }: {
    success?: string | ((result: TResult, vars: TVars) => string)
    /** The calling form shows errors itself, so skip the toast. */
    inlineErrors?: boolean
  } = {},
) {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: TVars) => {
      const { method, path, body } = request(vars)
      return api<TResult>(sandboxPath(sandboxId, `/admin${path}`), { method, token, body })
    },
    onSuccess: (result, vars) => {
      if (success) toast.success(typeof success === 'string' ? success : success(result, vars))
      void queryClient.invalidateQueries({ queryKey: adminKeys.all(sandboxId) })
      void queryClient.invalidateQueries({ queryKey: auctionKeys.all(sandboxId) })
      void queryClient.invalidateQueries({ queryKey: meQueryKey(sandboxId) })
    },
    onError: (error) => {
      if (inlineErrors) return
      toast.error(error instanceof Error ? error.message : 'Something went wrong')
    },
  })
}

export const useSetBalance = () =>
  useAdminMutation<{ userId: string; availableBalance: number }, Balance>(
    ({ userId, availableBalance }) => ({
      method: 'PUT',
      path: `/users/${userId}/balance`,
      body: { availableBalance },
    }),
    { success: 'Balance updated' },
  )
