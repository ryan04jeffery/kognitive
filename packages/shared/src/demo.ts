import { z } from 'zod'

/** Contracts for the demo layer: sandbox lifecycle and demo controls. */

export const SANDBOX_IDLE_TTL_MS = 24 * 60 * 60 * 1000

export const sandboxInfoSchema = z.object({
  sandboxId: z.string(),
  kind: z.enum(['DEMO', 'BLANK']),
  botsEnabled: z.boolean(),
  createdAt: z.iso.datetime(),
  /** When the sandbox will be deleted if nobody uses it again. */
  expiresAt: z.iso.datetime(),
})
export type SandboxInfo = z.infer<typeof sandboxInfoSchema>

export const FAST_FORWARD_MAX_MINUTES = 24 * 60

export const fastForwardSchema = z.union([
  z.object({ minutes: z.number().int().min(1).max(FAST_FORWARD_MAX_MINUTES) }),
  z.object({ target: z.literal('next-end') }),
])
export type FastForwardInput = z.infer<typeof fastForwardSchema>

export const fastForwardResultSchema = z.object({
  minutes: z.number().int(),
  shifted: z.number().int(),
})
export type FastForwardResult = z.infer<typeof fastForwardResultSchema>

export const setBotsSchema = z.object({ enabled: z.boolean() })

export const resetSandboxResponseSchema = z.object({ sandboxId: z.string() })
