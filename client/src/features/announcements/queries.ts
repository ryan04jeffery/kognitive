import type { Announcement, CreateAnnouncement } from '@auction-house/shared'
import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'

export const announcementsKey = (sandboxId: string) => ['announcements', sandboxId] as const

export function useAnnouncements() {
  const { sandboxId, token } = useSignedInSession()
  return useQuery({
    queryKey: announcementsKey(sandboxId),
    queryFn: ({ signal }) =>
      api<Announcement[]>(sandboxPath(sandboxId, '/announcements'), { token, signal }),
    staleTime: Infinity,
  })
}

export function prependAnnouncement(queryClient: QueryClient, sandboxId: string, a: Announcement) {
  queryClient.setQueryData<Announcement[]>(announcementsKey(sandboxId), (list) =>
    list && !list.some((x) => x.id === a.id) ? [a, ...list] : list,
  )
}

export function useCreateAnnouncement() {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateAnnouncement) =>
      api<Announcement>(sandboxPath(sandboxId, '/announcements'), {
        method: 'POST',
        token,
        body: input,
      }),
    onSuccess: (a) => prependAnnouncement(queryClient, sandboxId, a),
  })
}
