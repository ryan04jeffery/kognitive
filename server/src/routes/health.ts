import type { HealthResponse } from '@kognitive/shared'
import { Router } from 'express'

export const healthRouter = Router()

healthRouter.get('/', (_req, res) => {
  const body: HealthResponse = {
    status: 'ok',
    uptimeSeconds: process.uptime(),
    timestamp: new Date().toISOString(),
  }
  res.json(body)
})
