import { Stars } from '@/components/app/stars'
import { TeamTag } from '@/components/app/team-tag'
import { UserAvatar } from '@/components/app/user-avatar'
import { ArrowLeft, Star } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { StatusBadge } from '@/components/app/auction-status'
import { ItemArt } from '@/components/app/item-art'
import { CreditAmount } from '@/components/app/credit-amount'
import { ErrorState } from '@/components/app/page-states'
import { Button } from '@/components/ui/button'
import { BidHistory } from '@/features/auctions/bid-history'
import { BidPanel } from '@/features/auctions/bid-panel'
import { FavouriteButton } from '@/features/auctions/favourite-button'
import { useAuction, useToggleMarker } from '@/features/auctions/queries'
import { useSignedInSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

export function AuctionDetailPage() {
  const { auctionId = '' } = useParams()
  const { me, path } = useSignedInSession()
  const auction = useAuction(auctionId)
  const wishlist = useToggleMarker('wishlist')

  const back = (
    <Link
      to={path()}
      className="inline-flex items-center gap-1.5 rounded-md text-sm text-muted-foreground transition hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <ArrowLeft className="size-4" /> All auctions
    </Link>
  )

  if (auction.isError) {
    const missing = auction.error instanceof ApiError && auction.error.status === 404
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {back}
        <div className="mt-6">
          <ErrorState
            message={
              missing ? 'This auction does not exist in your sandbox.' : auction.error.message
            }
            onRetry={missing ? undefined : () => auction.refetch()}
          />
        </div>
      </div>
    )
  }

  if (auction.isPending) {
    return (
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        {back}
        <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_400px]">
          <div className="aspect-[4/3] animate-pulse rounded-lg bg-muted" />
          <div className="h-80 animate-pulse rounded-lg bg-muted" />
        </div>
      </div>
    )
  }

  const a = auction.data
  const facts = [
    { label: 'Market value', value: <CreditAmount value={a.marketValue} /> },
    { label: 'Starting bid', value: <CreditAmount value={a.startingBid} /> },
    { label: 'Opens', value: formatDateTime(a.startsAt) },
    { label: 'Closes', value: formatDateTime(a.endsAt) },
  ]

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      {back}
      <div className="mt-6 grid gap-8 lg:grid-cols-[1fr_400px]">
        <div className="min-w-0">
          <div className="relative overflow-hidden rounded-lg border">
            <ItemArt
              imageUrl={a.imageUrl}
              category={a.category}
              title={a.title}
              className="aspect-[16/10] w-full"
              iconClassName="size-28"
            />
            <StatusBadge auction={a} className="absolute top-4 left-4" />
          </div>

          <div className="mt-6 flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-sm font-medium tracking-wide text-muted-foreground uppercase">
                {a.category}
              </p>
              <h1 className="mt-1 text-2xl font-bold tracking-tight sm:text-3xl">{a.title}</h1>
              <TeamTag team={a.team} mine={me.team?.id === a.team.id} className="mt-2 text-sm" />
            </div>
            <div className="flex gap-2">
              <FavouriteButton
                auctionId={a.id}
                isFavourite={a.isFavourite}
                title={a.title}
                className="ring-1 ring-border"
              />
              {a.status === 'UPCOMING' && (
                <Button
                  variant={a.isWishlisted ? 'secondary' : 'outline'}
                  aria-pressed={a.isWishlisted}
                  onClick={() => wishlist.mutate({ auctionId: a.id, on: !a.isWishlisted })}
                >
                  <Star className={a.isWishlisted ? 'fill-amber-400 text-amber-500' : ''} />
                  {a.isWishlisted ? 'On your wishlist' : 'Add to wishlist'}
                </Button>
              )}
            </div>
          </div>

          <p className="mt-4 leading-relaxed text-muted-foreground">{a.description}</p>

          <dl className="mt-6 grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border sm:grid-cols-4">
            {facts.map((fact) => (
              <div key={fact.label} className="bg-card p-4">
                <dt className="text-xs text-muted-foreground">{fact.label}</dt>
                <dd className="mt-1 text-sm font-medium">{fact.value}</dd>
              </div>
            ))}
          </dl>

          {a.reviews.length > 0 && (
            <section className="mt-8" aria-labelledby="reviews-heading">
              <h2 id="reviews-heading" className="text-lg font-semibold">
                Reviews from the winner
              </h2>
              <ul className="mt-3 space-y-3">
                {a.reviews.map((r) => (
                  <li key={r.id} className="rounded-lg border bg-card p-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="flex items-center gap-2 text-sm font-medium">
                        <UserAvatar user={r.author} className="size-6" />
                        {r.author.displayName}
                      </span>
                      <Stars rating={r.rating} />
                    </div>
                    <p className="mt-2 text-sm whitespace-pre-line text-muted-foreground">
                      {r.body}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        <aside className="space-y-6 lg:sticky lg:top-24 lg:self-start">
          <BidPanel auction={a} />
          <BidHistory bids={a.bids} ended={a.status === 'ENDED'} />
        </aside>
      </div>
    </div>
  )
}
