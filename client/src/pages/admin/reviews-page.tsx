import type { ReviewStatus } from '@kognitive/shared'
import { Check, MessageSquareQuote, X } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { Stars } from '@/components/app/stars'
import { UserAvatar } from '@/components/app/user-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Skeleton } from '@/components/ui/skeleton'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { useAdminMutation, useReviews } from '@/features/admin/queries'
import { useSignedInSession } from '@/features/session/session'
import { formatDateTime } from '@/lib/format'
import { AdminPageHeader } from './admin-layout'

const statusCopy: Record<ReviewStatus, string> = {
  PENDING: 'Waiting',
  APPROVED: 'Approved',
  REJECTED: 'Rejected',
}

export function ReviewsPage() {
  const { path } = useSignedInSession()
  const [status, setStatus] = useState<ReviewStatus>('PENDING')
  const { data, isPending, error, refetch } = useReviews(status)
  const moderate = useAdminMutation<{ id: string; status: ReviewStatus }>(
    ({ id, status: next }) => ({ method: 'PATCH', path: `/reviews/${id}`, body: { status: next } }),
    { success: (_r, v) => (v.status === 'APPROVED' ? 'Review published' : 'Review hidden') },
  )

  return (
    <>
      <AdminPageHeader
        title="Reviews"
        description="Winners can review what they bought. Approved reviews appear on the item's page."
      />
      <Tabs value={status} onValueChange={(v) => setStatus(v as ReviewStatus)} className="mb-4">
        <TabsList>
          {(Object.keys(statusCopy) as ReviewStatus[]).map((s) => (
            <TabsTrigger key={s} value={s}>
              {statusCopy[s]}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-48 rounded-xl" />
      ) : data.length === 0 ? (
        <EmptyState
          icon={MessageSquareQuote}
          title={status === 'PENDING' ? 'No reviews waiting' : 'Nothing here yet'}
        >
          {status === 'PENDING' && 'New reviews from winners show up here for you to check.'}
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          {data.map((r) => (
            <Card key={r.id} className="py-0">
              <CardContent className="grid gap-3 p-4 sm:grid-cols-[1fr_auto] sm:items-start">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    <Stars rating={r.rating} />
                    <Link
                      to={path(`/auctions/${r.auction.id}`)}
                      className="truncate text-sm font-medium hover:underline"
                    >
                      {r.auction.title}
                    </Link>
                    {status !== 'PENDING' && (
                      <Badge variant="secondary">{statusCopy[r.status]}</Badge>
                    )}
                  </div>
                  <p className="mt-2 text-sm whitespace-pre-line">{r.body}</p>
                  <p className="mt-2 flex items-center gap-2 text-xs text-muted-foreground">
                    <UserAvatar user={r.author} className="size-5" />
                    {r.author.displayName} · {formatDateTime(r.createdAt)}
                  </p>
                </div>
                <div className="flex gap-2">
                  {r.status !== 'APPROVED' && (
                    <Button
                      size="sm"
                      onClick={() => moderate.mutate({ id: r.id, status: 'APPROVED' })}
                      disabled={moderate.isPending}
                    >
                      <Check /> Approve
                    </Button>
                  )}
                  {r.status !== 'REJECTED' && (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => moderate.mutate({ id: r.id, status: 'REJECTED' })}
                      disabled={moderate.isPending}
                    >
                      <X /> Reject
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  )
}
