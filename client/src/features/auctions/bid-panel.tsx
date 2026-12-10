import type { AuctionDetail } from '@kognitive/shared'
import { CircleCheck, Gavel, Info, Loader2 } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Countdown } from '@/components/app/auction-status'
import { KogAmount } from '@/components/app/kog-amount'
import { UserAvatar } from '@/components/app/user-avatar'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { useSignedInSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { bidEligibility } from './bid-eligibility'
import { usePlaceBid } from './queries'

export function BidPanel({ auction }: { auction: AuctionDetail }) {
  const { me } = useSignedInSession()
  const [confirming, setConfirming] = useState(false)
  const placeBid = usePlaceBid(auction.id)
  const eligibility = bidEligibility(auction, me)
  // While live the leader holds the item; once ended (including admin reassignment) the winner does.
  const holder = auction.status === 'ENDED' ? (auction.winner ?? auction.leader) : auction.leader

  const submit = (amount: number) => {
    placeBid.mutate(amount, {
      onSuccess: () => toast.success('You’re the highest bidder!', { description: auction.title }),
      onError: (error) =>
        toast.error('Bid not placed', {
          description:
            error instanceof ApiError ? error.message : 'Something went wrong. Try again.',
        }),
      onSettled: () => setConfirming(false),
    })
  }

  return (
    <section aria-labelledby="bid-heading" className="rounded-xl border bg-card p-5 shadow-sm">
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
        <KogAmount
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

      <div className="mt-5">
        {eligibility.canBid ? (
          <>
            <Button size="lg" className="h-12 w-full text-base" onClick={() => setConfirming(true)}>
              <Gavel className="size-5" />
              Bid all {formatAmount(eligibility.amount)} KogBucks
            </Button>
            <p className="mt-2 text-center text-xs text-muted-foreground">
              All-or-nothing: every bid is your entire available balance.
            </p>
          </>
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

      {eligibility.canBid && (
        <AlertDialog
          open={confirming}
          onOpenChange={(open) => !placeBid.isPending && setConfirming(open)}
        >
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Bid {formatAmount(eligibility.amount)} KogBucks?</AlertDialogTitle>
              <AlertDialogDescription>
                This commits your <strong>entire available balance</strong> to {auction.title}. The
                KogBucks are held while you lead. If someone outbids you, they’re released back to
                you straight away. If you win, they’re spent.
              </AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={placeBid.isPending}>Cancel</AlertDialogCancel>
              <AlertDialogAction
                disabled={placeBid.isPending}
                onClick={(event) => {
                  event.preventDefault() // keep the dialog open until the request finishes
                  submit(eligibility.amount)
                }}
              >
                {placeBid.isPending && <Loader2 className="size-4 animate-spin" />}
                Confirm bid
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      )}
    </section>
  )
}
