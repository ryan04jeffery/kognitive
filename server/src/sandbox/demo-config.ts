/** Limits for the public demo. Defaults suit tests and local dev; production reads the env. */
export interface DemoConfig {
  ipHashSalt: string
  maxActiveSandboxes: number
  sandboxesPerIpPerHour: number
  /** Cookie `Secure` flag: on in production (HTTPS). */
  secureCookies: boolean
}

export const defaultDemoConfig: DemoConfig = {
  ipHashSalt: 'kognitive-dev-salt',
  maxActiveSandboxes: 500,
  sandboxesPerIpPerHour: 10,
  secureCookies: false,
}
