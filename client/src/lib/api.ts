import { apiErrorSchema } from '@kognitive/shared'
import { syncServerTime } from './clock'

/** An error response from the API, with its stable machine-readable code. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string | null
  signal?: AbortSignal
}

export async function api<T>(
  path: string,
  { method = 'GET', body, token, signal }: RequestOptions = {},
) {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (token) headers.Authorization = `Bearer ${token}`

  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal,
    })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, 'NETWORK', 'Could not reach the server. Check your connection.')
  }

  syncServerTime(res.headers.get('X-Server-Time'))
  if (res.status === 204) return undefined as T

  const json: unknown = await res.json().catch(() => null)
  if (!res.ok) {
    const parsed = apiErrorSchema.safeParse(json)
    throw parsed.success
      ? new ApiError(res.status, parsed.data.error.code, parsed.data.error.message)
      : new ApiError(res.status, 'UNKNOWN', `Request failed (${res.status})`)
  }
  return json as T
}

export const sandboxPath = (sandboxId: string, path = '') =>
  `/s/${encodeURIComponent(sandboxId)}${path}`

/** Turns an API validation message (from z.prettifyError) into one readable line. */
export const firstLine = (message: string) =>
  message
    .split('\n')
    .map((l) => l.replace(/^✖\s*/, '').trim())
    .find((l) => l && !l.startsWith('→')) ?? message
