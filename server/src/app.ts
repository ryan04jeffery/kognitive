import express from 'express'
import helmet from 'helmet'
import { healthRouter } from './routes/health'

/** Builds the Express app without binding a port, so tests can drive it with supertest. */
export function createApp() {
  const app = express()
  app.disable('x-powered-by')
  app.use(helmet())
  app.use(express.json({ limit: '100kb' }))

  app.use('/api/health', healthRouter)

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'Not found' })
  })

  return app
}
