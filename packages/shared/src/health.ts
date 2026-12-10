import { z } from 'zod'

/**
 * Response contract for GET /api/health, shared by server and client. `status` is `error` (with
 * HTTP 503) when the database can't be reached, so a deploy health check fails instead of routing
 * traffic to an instance that can't serve it.
 */
export const healthResponseSchema = z.object({
  status: z.enum(['ok', 'error']),
  database: z.enum(['ok', 'unreachable']),
  uptimeSeconds: z.number().nonnegative(),
  timestamp: z.iso.datetime(),
})

export type HealthResponse = z.infer<typeof healthResponseSchema>
