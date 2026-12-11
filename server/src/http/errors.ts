import type { ApiError } from '@auction-house/shared'
import type { ErrorRequestHandler } from 'express'
import { z } from 'zod'

/** An error that is safe to show to the client, with an HTTP status and a stable code. */
export class AppError extends Error {
  override name = 'AppError'
  readonly status: number
  readonly code: string

  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

export const notFound = (what: string) => new AppError(404, 'NOT_FOUND', `${what} not found`)
export const unauthorized = () =>
  new AppError(401, 'UNAUTHORIZED', 'Sign in to continue (your session may have expired)')
export const forbidden = (message = 'You do not have access to this') =>
  new AppError(403, 'FORBIDDEN', message)
export const conflict = (message: string, code = 'CONFLICT') => new AppError(409, code, message)

const body = (code: string, message: string): ApiError => ({ error: { code, message } })

export const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  if (err instanceof AppError) {
    res.status(err.status).json(body(err.code, err.message))
    return
  }
  if (err instanceof z.ZodError) {
    res.status(400).json(body('VALIDATION_ERROR', z.prettifyError(err)))
    return
  }
  // Unique constraint violations (duplicate team name, email…) are client mistakes.
  if (typeof err === 'object' && err && 'code' in err && err.code === 'P2002') {
    res.status(409).json(body('CONFLICT', 'Something with that name or email already exists'))
    return
  }
  // body-parser errors (malformed JSON, payload too large) carry their own status.
  if (
    typeof err === 'object' &&
    err &&
    'status' in err &&
    typeof err.status === 'number' &&
    err.status < 500
  ) {
    res.status(err.status).json(body('BAD_REQUEST', 'Malformed request'))
    return
  }
  console.error('[http] unhandled error', err)
  res.status(500).json(body('INTERNAL', 'Something went wrong on our side'))
}
