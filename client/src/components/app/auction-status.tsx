import type { AuctionCore } from '@auction-house/shared'
import { Badge } from '@/components/ui/badge'
import { useServerNow } from '@/lib/clock'
import { formatCountdown, formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

type StatusFields = Pick<AuctionCore, 'status' | 'resolution' | 'startsAt' | 'endsAt'>

export function StatusBadge({ auction, className }: { auction: StatusFields; className?: string }) {
  if (auction.status === 'LIVE') {
    return (
      <Badge
        className={cn('gap-1.5 bg-live text-live-foreground shadow-sm hover:bg-live', className)}
      >
        <span className="relative flex size-1.5">
          <span className="absolute inline-flex size-full rounded-full bg-live-foreground opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex size-1.5 rounded-full bg-live-foreground" />
        </span>
        Live
      </Badge>
    )
  }
  if (auction.status === 'UPCOMING') {
    return (
      <Badge
        variant="secondary"
        className={cn('bg-background/90 text-foreground shadow-sm', className)}
      >
        Upcoming
      </Badge>
    )
  }
  const label = { SOLD: 'Sold', UNSOLD: 'No bids', REASSIGNED: 'Reassigned', RELISTED: 'Relisted' }
  return (
    <Badge variant="secondary" className={cn('bg-zinc-800/85 text-white shadow-sm', className)}>
      {auction.resolution ? label[auction.resolution] : 'Ended'}
    </Badge>
  )
}

/** "Ends in 4:12" / "Starts in 2h 05m" / "Ended 3 hours ago", ticking every second. */
export function Countdown({ auction, className }: { auction: StatusFields; className?: string }) {
  const now = useServerNow()
  const ends = Date.parse(auction.endsAt)
  const starts = Date.parse(auction.startsAt)

  if (auction.status === 'UPCOMING') {
    return (
      <span className={cn('tabular text-muted-foreground', className)}>
        Starts in {formatCountdown(starts - now)}
      </span>
    )
  }
  if (auction.status === 'LIVE') {
    const remaining = ends - now
    const urgent = remaining < 5 * 60_000
    return (
      <span
        className={cn('tabular', urgent ? 'font-semibold text-live' : 'text-foreground', className)}
      >
        {remaining > 0 ? `Ends in ${formatCountdown(remaining)}` : 'Closing…'}
      </span>
    )
  }
  return (
    <span className={cn('text-muted-foreground', className)}>
      Ended {formatRelative(ends, now)}
    </span>
  )
}
