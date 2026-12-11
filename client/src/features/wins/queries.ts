import type { CreateReviewInput, DeliveryChoice, Win } from '@auction-house/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'

export const winsKey = (sandboxId: string, userId: string) => ['wins', sandboxId, userId] as const

export function useWins() {
  const { sandboxId, token, me } = useSignedInSession()
  return useQuery({
    queryKey: winsKey(sandboxId, me.id),
    queryFn: ({ signal }) => api<Win[]>(sandboxPath(sandboxId, '/me/wins'), { token, signal }),
  })
}

function useWinMutation<TVars>(
  request: (vars: TVars) => { path: string; method: 'PUT' | 'POST'; body: unknown },
) {
  const { sandboxId, token, me } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (vars: TVars) => {
      const { path, method, body } = request(vars)
      return api(sandboxPath(sandboxId, `/me/wins${path}`), { method, token, body })
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: winsKey(sandboxId, me.id) }),
  })
}

export const useSetDelivery = () =>
  useWinMutation(({ orderId, choice }: { orderId: string; choice: DeliveryChoice }) => ({
    path: `/${orderId}/delivery`,
    method: 'PUT',
    body: choice,
  }))

export const useCreateReview = () =>
  useWinMutation(({ orderId, review }: { orderId: string; review: CreateReviewInput }) => ({
    path: `/${orderId}/review`,
    method: 'POST',
    body: review,
  }))
