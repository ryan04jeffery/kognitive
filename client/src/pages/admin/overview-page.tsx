import type { Analytics } from '@kognitive/shared'
import {
  Activity,
  Coins,
  Gavel,
  Hourglass,
  MessageSquareQuote,
  PackageX,
  Users,
} from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ErrorState } from '@/components/app/page-states'
import { UserAvatar } from '@/components/app/user-avatar'
import { swatches } from '@/components/app/palette'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { ChartCard, ColumnChart, DataTable, RankedBars } from '@/features/admin/charts'
import { useAnalytics } from '@/features/admin/queries'
import { useSignedInSession } from '@/features/session/session'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminPageHeader } from './admin-layout'

const hourLabel = new Intl.DateTimeFormat(undefined, { hour: 'numeric' })
const dayLabel = new Intl.DateTimeFormat(undefined, {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

export function OverviewPage() {
  const { data, isPending, error, refetch } = useAnalytics()

  return (
    <>
      <AdminPageHeader
        title="Overview"
        description="How this sandbox's auction is going. Updates live as people bid."
      />
      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <OverviewSkeleton />
      ) : (
        <OverviewContent analytics={data} />
      )}
    </>
  )
}

function OverviewContent({ analytics }: { analytics: Analytics }) {
  const { path } = useSignedInSession()
  const { kpis } = analytics

  const hours = analytics.bidsPerHour.map((h) => ({
    key: h.hour,
    label: hourLabel.format(new Date(h.hour)),
    value: h.bids,
  }))
  const days = analytics.dailySales.map((d) => ({
    key: d.date,
    label: dayLabel.format(new Date(`${d.date}T00:00:00Z`)),
    value: d.revenue,
    detail: `${d.itemsSold} ${d.itemsSold === 1 ? 'item' : 'items'} sold`,
  }))

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatTile
          icon={Gavel}
          label="Live auctions"
          value={kpis.liveAuctions}
          note={`${kpis.upcomingAuctions} upcoming`}
        />
        <StatTile
          icon={Activity}
          label="Bids in the last 24h"
          value={kpis.bidsLast24h}
          note={`${kpis.activeBiddersLast24h} active bidders`}
        />
        <StatTile
          icon={Coins}
          label="KogBucks spent"
          value={kpis.kogBucksSpent}
          note={`${formatAmount(kpis.kogBucksInCirculation)} still in wallets`}
        />
        <StatTile
          icon={Hourglass}
          label="Needs attention"
          value={kpis.unsoldAwaitingAction + kpis.pendingReviews}
          note={
            <span className="flex flex-wrap gap-x-3">
              <Link
                to={path('/admin/unsold')}
                className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
              >
                <PackageX className="size-3" /> {kpis.unsoldAwaitingAction} unsold
              </Link>
              <Link
                to={path('/admin/reviews')}
                className="inline-flex items-center gap-1 hover:text-foreground hover:underline"
              >
                <MessageSquareQuote className="size-3" /> {kpis.pendingReviews} reviews
              </Link>
            </span>
          }
        />
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard
          title="Bids per hour"
          description="Last 24 hours, in your local time"
          table={
            <DataTable
              columns={[
                { key: 'hour', label: 'Hour' },
                { key: 'bids', label: 'Bids', numeric: true },
              ]}
              rows={hours.map((h) => ({ hour: h.label, bids: h.value }))}
            />
          }
        >
          <ColumnChart data={hours} unit="bids" tickEvery={4} />
        </ChartCard>

        <ChartCard
          title="Sales by day"
          description="KogBucks paid for won items, last 14 days (UTC)"
          table={
            <DataTable
              columns={[
                { key: 'day', label: 'Day' },
                { key: 'items', label: 'Items sold', numeric: true },
                { key: 'revenue', label: 'KogBucks', numeric: true },
              ]}
              rows={days.map((d, i) => ({
                day: d.label,
                items: analytics.dailySales[i]!.itemsSold,
                revenue: formatAmount(d.value),
              }))}
            />
          }
        >
          <ColumnChart data={days} unit="KogBucks" tickEvery={3} />
        </ChartCard>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <ChartCard title="Spend by category" description="KogBucks paid for won items, all time">
          {analytics.categoryRevenue.length === 0 ? (
            <Quiet>Nothing has sold yet.</Quiet>
          ) : (
            <RankedBars
              rows={analytics.categoryRevenue.map((c) => ({
                key: c.category,
                label: c.category,
                value: c.revenue,
                detail: `${c.itemsSold} sold`,
              }))}
            />
          )}
        </ChartCard>

        <ChartCard title="Team leaderboard" description="KogBucks spent by each team's members">
          {analytics.teamLeaderboard.length === 0 ? (
            <Quiet>No teams yet.</Quiet>
          ) : (
            <RankedBars
              rows={analytics.teamLeaderboard.map((t) => ({
                key: t.team.id,
                label: t.team.name,
                value: t.spent,
                detail: `${t.wins} wins · ${t.members} members`,
                marker: (
                  <span
                    aria-hidden
                    className={cn(
                      'size-2.5 shrink-0 rounded-full',
                      swatches[t.team.color]?.solid ?? 'bg-muted',
                    )}
                  />
                ),
              }))}
            />
          )}
        </ChartCard>
      </div>

      <Card className="gap-4">
        <CardHeader>
          <CardTitle className="text-base">Top bidders</CardTitle>
        </CardHeader>
        <CardContent>
          {analytics.topBidders.length === 0 ? (
            <Quiet>No bids yet.</Quiet>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Bidder</TableHead>
                  <TableHead className="text-right">Bids</TableHead>
                  <TableHead className="text-right">Wins</TableHead>
                  <TableHead className="text-right">KogBucks spent</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {analytics.topBidders.map((b) => (
                  <TableRow key={b.user.id}>
                    <TableCell>
                      <span className="flex items-center gap-2">
                        <UserAvatar user={b.user} className="size-6" />
                        {b.user.displayName}
                      </span>
                    </TableCell>
                    <TableCell className="tabular text-right">{b.bids}</TableCell>
                    <TableCell className="tabular text-right">{b.wins}</TableCell>
                    <TableCell className="tabular text-right font-medium">
                      {formatAmount(b.spent)}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

function StatTile({
  icon: Icon,
  label,
  value,
  note,
}: {
  icon: typeof Users
  label: string
  value: number
  note?: ReactNode
}) {
  return (
    <Card className="gap-1 py-4">
      <CardContent className="px-4">
        <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
          <Icon className="size-3.5" /> {label}
        </p>
        <p className="mt-1.5 text-2xl font-semibold tracking-tight">{formatAmount(value)}</p>
        {note && <div className="mt-0.5 text-xs text-muted-foreground">{note}</div>}
      </CardContent>
    </Card>
  )
}

const Quiet = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-sm text-muted-foreground">{children}</p>
)

function OverviewSkeleton() {
  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-24 rounded-lg" />
        ))}
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <Skeleton className="h-72 rounded-lg" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
    </div>
  )
}
