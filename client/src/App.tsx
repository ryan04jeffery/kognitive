import { healthResponseSchema, type HealthResponse } from '@kognitive/shared'
import { useEffect, useState } from 'react'

type ApiState = { kind: 'loading' } | { kind: 'ok'; data: HealthResponse } | { kind: 'error' }

export default function App() {
  const [api, setApi] = useState<ApiState>({ kind: 'loading' })

  useEffect(() => {
    const controller = new AbortController()
    fetch('/api/health', { signal: controller.signal })
      .then((res) => res.json())
      .then((json) => setApi({ kind: 'ok', data: healthResponseSchema.parse(json) }))
      .catch((err: unknown) => {
        if (!(err instanceof DOMException && err.name === 'AbortError')) setApi({ kind: 'error' })
      })
    return () => controller.abort()
  }, [])

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-4 bg-slate-50 p-6 text-slate-900">
      <h1 className="text-4xl font-bold tracking-tight">Kognitive Auction</h1>
      <p className="text-slate-600">Rebuild in progress.</p>
      <p className="text-sm" role="status">
        API: {api.kind === 'loading' && <span className="text-slate-500">checking…</span>}
        {api.kind === 'ok' && <span className="font-medium text-emerald-600">online</span>}
        {api.kind === 'error' && <span className="font-medium text-rose-600">unreachable</span>}
      </p>
    </main>
  )
}
