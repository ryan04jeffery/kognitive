import { z } from 'zod'

const DEV_SALT = 'kognitive-dev-salt'

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().positive().default(4000),
    DATABASE_URL: z.url({ protocol: /^mysql$/ }),
    /** Hops of reverse proxy to trust for the client IP (1 on Railway). */
    TRUST_PROXY: z.coerce.number().int().min(0).default(0),
    /** Salt for hashing visitor IPs; set a long random value in production. */
    IP_HASH_SALT: z.string().min(8).default(DEV_SALT),
    MAX_ACTIVE_SANDBOXES: z.coerce.number().int().positive().default(500),
    SANDBOXES_PER_IP_PER_HOUR: z.coerce.number().int().positive().default(10),
  })
  .refine((env) => env.NODE_ENV !== 'production' || env.IP_HASH_SALT !== DEV_SALT, {
    message: 'Set IP_HASH_SALT to a long random value in production',
    path: ['IP_HASH_SALT'],
  })

export type Env = z.infer<typeof envSchema>

/** Parses and validates process.env, failing fast with a readable error on bad config. */
export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = envSchema.safeParse(source)
  if (!result.success) {
    throw new Error(`Invalid environment configuration:\n${z.prettifyError(result.error)}`)
  }
  return result.data
}
