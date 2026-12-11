import { z } from 'zod'

const DEV_SALT = 'auction-house-dev-salt'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url({ protocol: /^mysql$/ }),
    /** Hops of reverse proxy to trust for the client IP (1 behind Caddy). */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Salt for hashing visitor IPs; set a long random value in production. */
    IP_HASH_SALT: z.string().min(8).default(DEV_SALT),
    MAX_ACTIVE_SANDBOXES: z.coerce.number().int().positive().default(500),
    SANDBOXES_PER_IP_PER_HOUR: z.coerce.number().int().positive().default(10),
    /** Built client to serve in production. Defaults to client/dist next to the server. */
    CLIENT_DIST_DIR: z.string().min(1).optional(),
    /**
     * 1 when the site is only reachable over HTTPS (adds HSTS and upgrade-insecure-requests).
     * Defaults to 1 in production; set 0 to run a production build over plain http locally.
     */
    HTTPS_ONLY: z.enum(['0', '1']).optional(),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.IP_HASH_SALT !== DEV_SALT, {
    message: 'Set IP_HASH_SALT to a long random value in production',
    path: ['IP_HASH_SALT'],
  })

  .transform(({ HTTPS_ONLY, ...env }) => ({
    ...env,
    HTTPS_ONLY: (HTTPS_ONLY ?? (env.NODE_ENV === 'production' ? '1' : '0')) === '1',
  }))

export type Env = z.infer<typeof envSchema>

/** Parses and validates process.env, failing fast with a readable error on bad config. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
