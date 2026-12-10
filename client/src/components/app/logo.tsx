import { Gavel } from 'lucide-react'
import { cn } from '@/lib/utils'

/** `compact` hides the wordmark on small screens (it stays readable to screen readers). */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2 font-semibold tracking-tight', className)}>
      <span className="inline-flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground shadow-sm">
        <Gavel className="size-4" aria-hidden />
      </span>
      <span className={cn(compact && 'sr-only sm:not-sr-only')}>Kognitive</span>
    </span>
  )
}
