import {
  personaSchema,
  sandboxInfoSchema,
  type FastForwardInput,
  type FastForwardResult,
  type SandboxInfo,
} from '@auction-house/shared'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { z } from 'zod'
import { useSession, useSignedInSession } from '@/features/session/session'
import { api, sandboxPath } from '@/lib/api'
import { sessionTokens } from '@/lib/session-storage'

export const demoKeys = {
  info: (sandboxId: string) => ['demo', sandboxId, 'info'] as const,
  personas: (sandboxId: string) => ['personas', sandboxId] as const,
}

/** Personas anyone can sign in as (no token needed). */
export function usePersonas() {
  const { sandboxId } = useSession()
  return useQuery({
    queryKey: demoKeys.personas(sandboxId),
    queryFn: async ({ signal }) =>
      z.array(personaSchema).parse(await api(sandboxPath(sandboxId, '/personas'), { signal })),
  })
}

export function useSandboxInfo() {
  const { sandboxId, token } = useSignedInSession()
  return useQuery({
    queryKey: demoKeys.info(sandboxId),
    queryFn: async ({ signal }) =>
      sandboxInfoSchema.parse(await api(sandboxPath(sandboxId, '/demo'), { token, signal })),
  })
}

const describeSkip = (minutes: number) =>
  minutes < 60
    ? `${minutes} minute${minutes === 1 ? '' : 's'}`
    : `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`

export function useFastForward() {
  const { sandboxId, token } = useSignedInSession()
  return useMutation({
    mutationFn: (input: FastForwardInput) =>
      api<FastForwardResult>(sandboxPath(sandboxId, '/demo/fast-forward'), {
        method: 'POST',
        token,
        body: input,
      }),
    // The server broadcasts `sandbox:changed`, which refreshes every tab including this one.
    onSuccess: ({ minutes }) => toast.success(`Skipped ahead ${describeSkip(minutes)}`),
    onError: (error) => toast.error(error.message),
  })
}

export function useSetBots() {
  const { sandboxId, token } = useSignedInSession()
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (enabled: boolean) =>
      api<SandboxInfo>(sandboxPath(sandboxId, '/demo/bots'), {
        method: 'PUT',
        token,
        body: { enabled },
      }),
    onSuccess: (info) => {
      queryClient.setQueryData(demoKeys.info(sandboxId), info)
      toast.success(info.botsEnabled ? 'Simulated bidders are back' : 'Simulated bidders paused')
    },
    onError: (error) => toast.error(error.message),
  })
}

/** Moves this tab to a sandbox (after a reset), dropping the old sandbox's session. */
export function useMoveToSandbox() {
  const { sandboxId } = useSession()
  const navigate = useNavigate()
  return (nextSandboxId: string) => {
    sessionTokens.clear(sandboxId)
    navigate(`/s/${nextSandboxId}`, { replace: true })
  }
}

export function useResetSandbox() {
  const { sandboxId, token } = useSignedInSession()
  const moveTo = useMoveToSandbox()
  return useMutation({
    mutationFn: () =>
      api<{ sandboxId: string }>(sandboxPath(sandboxId, '/demo/reset'), { method: 'POST', token }),
    onSuccess: ({ sandboxId: next }) => {
      toast.success('Fresh sandbox ready', { description: 'Pick who to be.' })
      moveTo(next)
    },
    onError: (error) => toast.error(error.message),
  })
}
