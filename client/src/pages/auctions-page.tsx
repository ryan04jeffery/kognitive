import {
  AUCTION_SORTS,
  auctionSortSchema,
  auctionViewSchema,
  type AuctionSort,
  type AuctionView,
} from '@auction-house/shared'
import { Gavel, Heart, Search, Star } from 'lucide-react'
import { useDeferredValue } from 'react'
import { useSearchParams } from 'react-router'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { SegmentedControl } from '@/components/app/segmented-control'
import { AuctionCard, AuctionCardSkeleton } from '@/features/auctions/auction-card'
import { useAuctions } from '@/features/auctions/queries'
import { useSignedInSession } from '@/features/session/session'

const VIEWS: { value: AuctionView; label: string }[] = [
  { value: 'live', label: 'Live' },
  { value: 'upcoming', label: 'Upcoming' },
  { value: 'ended', label: 'Ended' },
  { value: 'favourites', label: 'Favourites' },
  { value: 'wishlist', label: 'Wishlist' },
]

const SORT_LABELS: Record<AuctionSort, string> = {
  'ending-soon': 'Ending soon',
  'highest-bid': 'Highest bid',
  'most-bids': 'Most bids',
  newest: 'Newest',
  'lowest-value': 'Lowest value',
}

const emptyCopy: Record<AuctionView, { title: string; body: string; icon: typeof Gavel }> = {
  live: {
    title: 'Nothing live right now',
    body: 'Check the Upcoming tab to see what opens next.',
    icon: Gavel,
  },
  upcoming: {
    title: 'No upcoming auctions',
    body: 'New items will appear here before they open.',
    icon: Gavel,
  },
  ended: {
    title: 'No finished auctions yet',
    body: 'Results will show here once auctions close.',
    icon: Gavel,
  },
  favourites: {
    title: 'No favourites yet',
    body: 'Tap the heart on any item to keep track of it here.',
    icon: Heart,
  },
  wishlist: {
    title: 'Your wishlist is empty',
    body: 'Add upcoming items to your wishlist from their detail page.',
    icon: Star,
  },
  all: { title: 'No auctions', body: '', icon: Gavel },
}

export function AuctionsPage() {
  const { me } = useSignedInSession()
  const [params, setParams] = useSearchParams()
  // View, sort and search live in the URL so they survive reloads and can be shared.
  const view = auctionViewSchema.catch('live').parse(params.get('view') ?? undefined)
  const sort = auctionSortSchema.catch('ending-soon').parse(params.get('sort') ?? undefined)
  const q = params.get('q') ?? ''
  const deferredQ = useDeferredValue(q)

  const update = (key: string, value: string, fallback: string) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (value === fallback) next.delete(key)
        else next.set(key, value)
        return next
      },
      { replace: true },
    )

  const auctions = useAuctions({ view, sort, q: deferredQ })
  const empty = emptyCopy[view]

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Auctions</h1>
        <p className="text-muted-foreground">
          {me.role === 'ADMIN'
            ? 'Every auction in your sandbox, updating live.'
            : me.team
              ? `You can bid on ${me.team.name}’s lots. Your bid is held until you win or get outbid.`
              : 'You’re not in a team yet, so you can watch but not bid.'}
        </p>
      </div>

      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center">
        <div className="overflow-x-auto">
          <SegmentedControl
            label="Show auctions"
            value={view}
            onChange={(v) => update('view', v, 'live')}
            options={VIEWS}
          />
        </div>
        <div className="flex flex-1 gap-3 lg:justify-end">
          <div className="relative flex-1 lg:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="search"
              value={q}
              onChange={(e) => update('q', e.target.value, '')}
              placeholder="Search items or categories"
              aria-label="Search auctions"
              className="pl-9"
            />
          </div>
          <Select value={sort} onValueChange={(v) => update('sort', v, 'ending-soon')}>
            <SelectTrigger className="w-40" aria-label="Sort auctions">
              <SelectValue />
            </SelectTrigger>
            <SelectContent align="end">
              {AUCTION_SORTS.map((s) => (
                <SelectItem key={s} value={s}>
                  {s === 'ending-soon' && view === 'upcoming' ? 'Starting soon' : SORT_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="mt-6">
        {auctions.isError ? (
          <ErrorState message={auctions.error.message} onRetry={() => auctions.refetch()} />
        ) : auctions.isPending ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {Array.from({ length: 8 }, (_, i) => (
              <AuctionCardSkeleton key={i} />
            ))}
          </div>
        ) : auctions.data.length === 0 ? (
          <EmptyState icon={empty.icon} title={q ? 'No matches' : empty.title}>
            {q ? `Nothing matches “${q}”.` : empty.body}
          </EmptyState>
        ) : (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
            {auctions.data.map((auction) => (
              <AuctionCard key={auction.id} auction={auction} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
