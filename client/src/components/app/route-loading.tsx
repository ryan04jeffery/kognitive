import { Loader2 } from 'lucide-react'

/**
 * Shown on a first visit while a code-split section of the app downloads. Kept dependency-light
 * because it ships in the first-load bundle.
 */
export function RouteLoading() {
  return (
    <div role="status" className="grid min-h-svh place-items-center text-muted-foreground">
      <Loader2 className="size-6 animate-spin motion-reduce:animate-none" aria-hidden />
      <span className="sr-only">Loading…</span>
    </div>
  )
}
