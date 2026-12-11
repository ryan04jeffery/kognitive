import type { AuctionSummary } from '@auction-house/shared'
import { Gavel, Trophy } from 'lucide-react'
import { Link } from 'react-router'
import { Countdown, StatusBadge } from '@/components/app/auction-status'
import { ItemArt } from '@/components/app/item-art'
import { CreditAmount } from '@/components/app/credit-amount'
import { TeamTag } from '@/components/app/team-tag'
import { UserAvatar } from '@/components/app/user-avatar'
import { useSignedInSession } from '@/features/session/session'
import { cn } from '@/lib/utils'
import { FavouriteButton } from './favourite-button'

export function AuctionCard({ auction }: { auction: AuctionSummary }) {
  const { me, path } = useSignedInSession()
  const leading = auction.status === 'LIVE' && auction.leader?.id === me.id
  const won = auction.winner?.id === me.id
  const price = auction.currentBid ?? auction.startingBid

  return (
    <Link
      to={path(`/auctions/${auction.id}`)}
      className={cn(
        'group flex flex-col overflow-hidden rounded-lg border bg-card transition-colors hover:border-foreground/30 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        (leading || won) && 'ring-2 ring-success/60',
      )}
    >
      <div className="relative">
        <ItemArt
          imageUrl={auction.imageUrl}
          category={auction.category}
          title={auction.title}
          className="aspect-[4/3] w-full border-b"
        />
        <StatusBadge auction={auction} className="absolute top-3 left-3" />
        <FavouriteButton
          auctionId={auction.id}
          isFavourite={auction.isFavourite}
          title={auction.title}
          className="absolute top-2.5 right-2.5"
        />
        {(leading || won) && (
          <span className="absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-full bg-success px-2.5 py-1 text-xs font-semibold text-success-foreground shadow-sm">
            <Trophy className="size-3.5" /> {won ? 'You won' : 'You’re leading'}
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-3 p-4">
        <div>
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {auction.category}
          </p>
          <h2 className="mt-0.5 line-clamp-1 font-display text-base leading-snug font-bold">
            {auction.title}
          </h2>
          <TeamTag team={auction.team} mine={me.team?.id === auction.team.id} className="mt-1.5" />
        </div>

        <div className="mt-auto flex items-end justify-between gap-2">
          <div>
            <p className="text-xs text-muted-foreground">
              {auction.currentBid === null
                ? 'Starting bid'
                : auction.status === 'ENDED'
                  ? 'Final bid'
                  : 'Current bid'}
            </p>
            <CreditAmount value={price} className="text-lg" />
          </div>
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {auction.leader && <UserAvatar user={auction.leader} size="xs" />}
            <Gavel className="size-3.5" aria-hidden />
            <span className="tabular">{auction.bidCount}</span>
            <span className="sr-only">bids</span>
          </div>
        </div>

        <div className="border-t pt-3 text-sm">
          <Countdown auction={auction} />
        </div>
      </div>
    </Link>
  )
}

export function AuctionCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      <div className="aspect-[4/3] animate-pulse bg-muted" />
      <div className="space-y-3 p-4">
        <div className="h-3 w-16 animate-pulse rounded bg-muted" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-muted" />
        <div className="h-6 w-24 animate-pulse rounded bg-muted" />
        <div className="h-4 w-28 animate-pulse rounded bg-muted" />
      </div>
    </div>
  )
}
