import type { BidView } from '@auction-house/shared'
import { Gavel } from 'lucide-react'
import { CreditAmount } from '@/components/app/credit-amount'
import { UserAvatar } from '@/components/app/user-avatar'
import { useSignedInSession } from '@/features/session/session'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'

const statusLabel = { LEADING: 'Leading', OUTBID: 'Outbid', WON: 'Won' } as const

export function BidHistory({ bids, ended = false }: { bids: BidView[]; ended?: boolean }) {
  const { me } = useSignedInSession()
  const now = useServerNow()

  return (
    <section aria-labelledby="history-heading" className="rounded-lg border bg-card">
      <h2 id="history-heading" className="border-b px-5 py-3 text-sm font-semibold">
        Bid history
      </h2>
      {bids.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-sm text-muted-foreground">
          <Gavel className="size-6" />
          {ended ? 'Nobody bid on this one.' : 'No bids yet. Be the first.'}
        </div>
      ) : (
        <ol className="max-h-96 divide-y overflow-y-auto" aria-live="polite">
          {bids.map((bid) => (
            <li
              key={bid.id}
              className={cn(
                'flex animate-in items-center gap-3 px-5 py-3 duration-500 fade-in slide-in-from-top-1',
                bid.status !== 'OUTBID' && 'bg-success/5',
              )}
            >
              <UserAvatar user={bid.bidder} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">
                  {bid.bidder.id === me.id ? 'You' : bid.bidder.displayName}
                </p>
                <p className="text-xs text-muted-foreground">
                  {formatRelative(Date.parse(bid.createdAt), now)}
                </p>
              </div>
              <div className="text-right">
                <CreditAmount
                  value={bid.amount}
                  className={cn(
                    'text-sm',
                    bid.status === 'OUTBID' && 'text-muted-foreground line-through decoration-1',
                  )}
                />
                <p
                  className={cn(
                    'text-xs',
                    bid.status === 'OUTBID' ? 'text-muted-foreground' : 'font-medium text-success',
                  )}
                >
                  {statusLabel[bid.status]}
                </p>
              </div>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
