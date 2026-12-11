import type { ApiError as ApiErrorBody } from '@auction-house/shared'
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

/**
 * Hand-written guard rather than the shared zod schema: this module is on the landing page's
 * critical path, and keeping zod out of it saves a large chunk of first-load JavaScript.
 */
function isErrorBody(json: unknown): json is ApiErrorBody {
  if (typeof json !== 'object' || json === null || !('error' in json)) return false
  const error = (json as { error: unknown }).error
  return (
    typeof error === 'object' &&
    error !== null &&
    typeof (error as { code?: unknown }).code === 'string' &&
    typeof (error as { message?: unknown }).message === 'string'
  )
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
    throw isErrorBody(json)
      ? new ApiError(res.status, json.error.code, json.error.message)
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
