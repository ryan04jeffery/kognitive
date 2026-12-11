import type { Request, Response } from 'express'
import { SANDBOX_IDLE_TTL_MS } from '@auction-house/shared'

/**
 * Remembers the visitor's sandbox so the landing page can offer "pick up where you left off".
 * httpOnly: page scripts never see it. It is a convenience, not a credential: the sandbox id in the
 * URL is what grants access, and sign-in inside the sandbox is per tab.
 */
export const SANDBOX_COOKIE = 'kog_sandbox'

export function readSandboxCookie(req: Request) {
  const header = req.headers.cookie ?? ''
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (name === SANDBOX_COOKIE) {
      const value = decodeURIComponent(rest.join('='))
      return /^[a-z0-9]{10,40}$/i.test(value) ? value : null
    }
  }
  return null
}

export function setSandboxCookie(res: Response, sandboxId: string, secure: boolean) {
  res.cookie(SANDBOX_COOKIE, sandboxId, {
    httpOnly: true,
    sameSite: 'lax',
    secure,
    path: '/',
    maxAge: SANDBOX_IDLE_TTL_MS,
  })
}

export function clearSandboxCookie(res: Response, secure: boolean) {
  res.clearCookie(SANDBOX_COOKIE, { httpOnly: true, sameSite: 'lax', secure, path: '/' })
}
