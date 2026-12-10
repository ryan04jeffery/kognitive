import { z } from 'zod'

/** Contracts for the demo layer: sandbox lifecycle, demo controls and email-code sign-in. */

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

// ─────────────────────────────────────────────────────────────── email codes

export const LOGIN_CODE_TTL_MS = 10 * 60 * 1000
export const LOGIN_CODE_MAX_ATTEMPTS = 5

export const requestLoginCodeSchema = z.object({ email: z.email().max(191) })

/**
 * There is no real email in the demo, so the code is returned for the UI's "demo inbox". The
 * response shape is identical whether or not the address exists.
 */
export const requestLoginCodeResponseSchema = z.object({
  demoCode: z.string().nullable(),
  expiresAt: z.iso.datetime(),
})
export type RequestLoginCodeResponse = z.infer<typeof requestLoginCodeResponseSchema>

export const verifyLoginCodeSchema = z.object({
  email: z.email().max(191),
  code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'),
})
