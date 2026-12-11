/**
 * Session tokens live in sessionStorage, which is per browser tab. That is deliberate: it lets a
 * reviewer open a second tab as a different persona in the same sandbox and watch them interact.
 */
const key = (sandboxId: string) => `auction-house:session:${sandboxId}`

export const sessionTokens = {
  get: (sandboxId: string) => sessionStorage.getItem(key(sandboxId)),
  set: (sandboxId: string, token: string) => sessionStorage.setItem(key(sandboxId), token),
  clear: (sandboxId: string) => sessionStorage.removeItem(key(sandboxId)),
}
