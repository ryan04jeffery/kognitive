import express, { type RequestHandler, Router } from 'express'
import { existsSync } from 'node:fs'
import path from 'node:path'

/**
 * Serves the built React app from `dir` (production only; in development Vite serves it).
 * Hashed files under /assets are cached for a year; everything else, including index.html, is
 * revalidated so a deploy is picked up on the next visit. Unknown page GETs (no file extension) get index.html so
 * client-side routes like /s/:id/auctions work on reload.
 */
export function staticClient(dir: string): Router {
  const indexHtml = path.join(dir, 'index.html')
  if (!existsSync(indexHtml)) {
    throw new Error(`Client build not found at ${dir}. Run \`npm run build\` first.`)
  }

  const router = Router()
  router.use(
    express.static(dir, {
      index: false,
      setHeaders(res, filePath) {
        const hashed = filePath.startsWith(path.join(dir, 'assets') + path.sep)
        res.setHeader(
          'Cache-Control',
          hashed ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
        )
      },
    }),
  )

  const spaFallback: RequestHandler = (req, res, next) => {
    // Only page routes (no file extension): a missing /assets/*.js must 404, not become HTML.
    const isPageRoute = path.extname(req.path) === ''
    if ((req.method !== 'GET' && req.method !== 'HEAD') || !isPageRoute || !req.accepts('html')) {
      return next()
    }
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(indexHtml)
  }
  router.use(spaFallback)
  return router
}
