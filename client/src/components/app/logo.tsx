import { cn } from '@/lib/utils'

/** The brand mark: an auction paddle, tilted mid-raise, with an "R" lot mark. */
export function PaddleMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden className={cn('size-7 shrink-0', className)}>
      <g transform="rotate(-16 12 12)">
        <rect x="10.7" y="13.4" width="2.6" height="9.6" rx="1.3" className="fill-foreground" />
        <rect x="5.2" y="1.2" width="13.6" height="12.6" rx="4.2" className="fill-foreground" />
        <g
          className="stroke-mark dark:stroke-background"
          strokeWidth="1.9"
          strokeLinecap="round"
          fill="none"
        >
          <path d="M9.4 10.8V4.4h3a1.8 1.8 0 0 1 0 3.6h-3" strokeLinejoin="round" />
          <path d="m12 8 2.6 2.8" />
        </g>
      </g>
    </svg>
  )
}

/** `compact` hides the wordmark below desktop widths (it stays readable to screen readers). */
export function Logo({ className, compact = false }: { className?: string; compact?: boolean }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <PaddleMark />
      <span
        className={cn(
          'font-display text-[1.15rem] leading-none font-bold tracking-[-0.02em] whitespace-nowrap',
          compact && 'sr-only lg:not-sr-only lg:whitespace-nowrap',
        )}
      >
        Ryan’s Auction House
      </span>
    </span>
  )
}
