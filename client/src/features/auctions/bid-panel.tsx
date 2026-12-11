import { type AuctionDetail, bidIncrement } from '@auction-house/shared'
import { CircleCheck, Coins, Info, Loader2 } from 'lucide-react'
import { useId, useState } from 'react'
import { toast } from 'sonner'
import { Countdown } from '@/components/app/auction-status'
import { CreditAmount } from '@/components/app/credit-amount'
import { UserAvatar } from '@/components/app/user-avatar'
import { Button } from '@/components/ui/button'
import { useSignedInSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { bidEligibility } from './bid-eligibility'
import { usePlaceBid } from './queries'

export function BidPanel({ auction }: { auction: AuctionDetail }) {
  const { me } = useSignedInSession()
  const placeBid = usePlaceBid(auction.id)
  const eligibility = bidEligibility(auction, me)
  // While live the leader holds the item; once ended (including admin reassignment) the winner does.
  const holder = auction.status === 'ENDED' ? (auction.winner ?? auction.leader) : auction.leader

  return (
    <section aria-labelledby="bid-heading" className="rounded-lg border bg-card p-5">
      <h2 id="bid-heading" className="sr-only">
        Bidding
      </h2>
      <div className="flex items-center justify-between text-sm">
        <Countdown auction={auction} className="text-base" />
        <span className="text-muted-foreground">
          {auction.bidCount} {auction.bidCount === 1 ? 'bid' : 'bids'}
        </span>
      </div>

      <div className="mt-4">
        <p className="text-sm text-muted-foreground">
          {auction.currentBid === null
            ? 'Starting bid'
            : auction.resolution === 'REASSIGNED'
              ? 'Assigned for'
              : auction.status === 'ENDED'
                ? 'Winning bid'
                : 'Current bid'}
        </p>
        <CreditAmount
          value={auction.currentBid ?? auction.startingBid}
          className="text-4xl tracking-tight"
        />
        {holder && (
          <p className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
            <UserAvatar user={holder} size="xs" />
            {auction.resolution === 'REASSIGNED'
              ? 'Given by an admin to'
              : auction.status === 'ENDED'
                ? 'Won by'
                : 'Leading:'}{' '}
            <span className="font-medium text-foreground">
              {holder.id === me.id ? 'You' : holder.displayName}
            </span>
          </p>
        )}
      </div>

      <div className="mt-5 border-t pt-5">
        {eligibility.canBid ? (
          <BidForm
            // A new price (someone else bid) resets the suggestion to the new minimum.
            key={eligibility.minimum}
            minimum={eligibility.minimum}
            maximum={eligibility.maximum}
            pending={placeBid.isPending}
            onBid={(amount) =>
              placeBid.mutate(amount, {
                onSuccess: () =>
                  toast.success(`You’re the highest bidder at ${formatAmount(amount)}`, {
                    description: auction.title,
                  }),
                onError: (error) =>
                  toast.error('Bid not placed', {
                    description:
                      error instanceof ApiError
                        ? error.message
                        : 'Something went wrong. Try again.',
                  }),
              })
            }
          />
        ) : (
          <p
            className={cn(
              'flex gap-2 rounded-lg p-3 text-sm',
              eligibility.reason === 'leading'
                ? 'bg-success/10 text-success'
                : 'bg-muted text-muted-foreground',
            )}
          >
            {eligibility.reason === 'leading' ? (
              <CircleCheck className="mt-0.5 size-4 shrink-0" />
            ) : (
              <Info className="mt-0.5 size-4 shrink-0" />
            )}
            {eligibility.message}
          </p>
        )}
      </div>
    </section>
  )
}

/** Quick picks: the minimum, then a couple of bigger steps, all within what the bidder has. */
function suggestions(minimum: number, maximum: number) {
  const step = bidIncrement(minimum)
  return [...new Set([minimum, minimum + 2 * step, minimum + 5 * step])].filter(
    (amount) => amount <= maximum,
  )
}

function BidForm({
  minimum,
  maximum,
  pending,
  onBid,
}: {
  minimum: number
  maximum: number
  pending: boolean
  onBid: (amount: number) => void
}) {
  const inputId = useId()
  const hintId = useId()
  const [draft, setDraft] = useState(String(minimum))
  const amount = Number(draft)
  const error =
    draft.trim() === '' || !Number.isInteger(amount)
      ? 'Enter a whole number of credits.'
      : amount < minimum
        ? `The minimum bid is ${formatAmount(minimum)}.`
        : amount > maximum
          ? `You have ${formatAmount(maximum)} available.`
          : null

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault()
        if (!error && !pending) onBid(amount)
      }}
    >
      <label htmlFor={inputId} className="text-sm font-medium">
        Your bid
      </label>
      <div className="mt-2 flex gap-2">
        <div className="relative flex-1">
          <Coins
            aria-hidden
            className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-amber-500"
          />
          <input
            id={inputId}
            inputMode="numeric"
            autoComplete="off"
            value={draft}
            onChange={(event) => setDraft(event.target.value.replace(/[^\d]/g, ''))}
            aria-invalid={error ? true : undefined}
            aria-describedby={hintId}
            className="tabular h-12 w-full rounded-md border border-input bg-background pr-3 pl-9 text-lg font-semibold outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/30 aria-invalid:border-destructive"
          />
        </div>
        <Button type="submit" size="lg" className="h-12 px-6" disabled={!!error || pending}>
          {pending && <Loader2 className="animate-spin" />}
          Place bid
        </Button>
      </div>
      <p
        id={hintId}
        className={cn('mt-2 text-xs', error ? 'text-destructive' : 'text-muted-foreground')}
      >
        {error ??
          `Minimum ${formatAmount(minimum)} · you have ${formatAmount(maximum)} available. Your bid is held while you lead and comes back if you’re outbid.`}
      </p>
      <div className="mt-3 flex flex-wrap gap-2" aria-label="Quick amounts" role="group">
        {suggestions(minimum, maximum).map((value) => (
          <Button
            key={value}
            type="button"
            variant="outline"
            size="sm"
            className="tabular"
            aria-pressed={amount === value}
            onClick={() => setDraft(String(value))}
          >
            {formatAmount(value)}
          </Button>
        ))}
      </div>
    </form>
  )
}
