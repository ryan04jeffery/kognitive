import type { Me } from '@kognitive/shared'
import { createContext, useContext } from 'react'

export interface SessionValue {
  sandboxId: string
  token: string | null
  me: Me | undefined
  /** Starts a session in this tab as the given persona. */
  signIn: (userId: string) => Promise<Me>
  /** Starts a session with an email one-time code. */
  signInWithCode: (email: string, code: string) => Promise<Me>
  signOut: () => void
  /** Path helper scoped to this sandbox, e.g. path('/auctions'). */
  path: (p?: string) => string
}

export const SessionContext = createContext<SessionValue | null>(null)

export const meQueryKey = (sandboxId: string) => ['me', sandboxId] as const

export function useSession() {
  const value = useContext(SessionContext)
  if (!value) throw new Error('useSession must be used inside <SessionProvider>')
  return value
}

/** For components that only render once signed in. */
export function useSignedInSession() {
  const session = useSession()
  if (!session.token || !session.me) throw new Error('useSignedInSession used before sign-in')
  return session as SessionValue & { token: string; me: Me }
}
