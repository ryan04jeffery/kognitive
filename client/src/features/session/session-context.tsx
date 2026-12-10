import {
  createSessionResponseSchema,
  meSchema,
  type CreateSessionResponse,
} from '@kognitive/shared'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { api, ApiError, sandboxPath } from '@/lib/api'
import { sessionTokens } from '@/lib/session-storage'
import { meQueryKey, SessionContext, type SessionValue } from './session'

export function SessionProvider({
  sandboxId,
  children,
}: {
  sandboxId: string
  children: ReactNode
}) {
  const queryClient = useQueryClient()
  const [token, setToken] = useState(() => sessionTokens.get(sandboxId))

  const signOut = useCallback(() => {
    sessionTokens.clear(sandboxId)
    setToken(null)
    queryClient.clear()
  }, [queryClient, sandboxId])

  const meQuery = useQuery({
    queryKey: meQueryKey(sandboxId),
    enabled: Boolean(token),
    queryFn: async ({ signal }) => {
      try {
        return meSchema.parse(await api(sandboxPath(sandboxId, '/me'), { token, signal }))
      } catch (error) {
        // Expired or foreign session: drop it and fall back to the persona picker.
        if (error instanceof ApiError && error.status === 401) signOut()
        throw error
      }
    },
  })

  const accept = useCallback(
    (res: CreateSessionResponse) => {
      const { token: newToken, me } = createSessionResponseSchema.parse(res)
      queryClient.clear()
      sessionTokens.set(sandboxId, newToken)
      queryClient.setQueryData(meQueryKey(sandboxId), me)
      setToken(newToken)
      return me
    },
    [queryClient, sandboxId],
  )

  const signIn = useCallback(
    async (userId: string) =>
      accept(
        await api<CreateSessionResponse>(sandboxPath(sandboxId, '/session'), {
          method: 'POST',
          body: { userId },
        }),
      ),
    [accept, sandboxId],
  )

  const signInWithCode = useCallback(
    async (email: string, code: string) =>
      accept(
        await api<CreateSessionResponse>(sandboxPath(sandboxId, '/login-codes/verify'), {
          method: 'POST',
          body: { email, code },
        }),
      ),
    [accept, sandboxId],
  )

  const value = useMemo<SessionValue>(
    () => ({
      sandboxId,
      token,
      me: meQuery.data,
      signIn,
      signInWithCode,
      signOut,
      path: (p = '') => `/s/${sandboxId}${p}`,
    }),
    [sandboxId, token, meQuery.data, signIn, signInWithCode, signOut],
  )

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>
}
