import type { AdminAuction, AuctionStatus } from '@auction-house/shared'
import { Gavel, MoreHorizontal, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { TeamTag } from '@/components/app/team-tag'
import { StatusBadge } from '@/components/app/auction-status'
import { CreditAmount } from '@/components/app/credit-amount'
import { EmptyState, ErrorState } from '@/components/app/page-states'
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
import { Button, buttonVariants } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { SegmentedControl } from '@/components/app/segmented-control'
import { AuctionFormDialog } from '@/features/admin/auction-form-dialog'
import { useAdminAuctions, useAdminMutation } from '@/features/admin/queries'
import { useSignedInSession } from '@/features/session/session'
import { formatDateTime } from '@/lib/format'
import { AdminPageHeader } from './admin-layout'

type Filter = 'all' | AuctionStatus

export function AuctionsAdminPage() {
  const { path } = useSignedInSession()
  const { data, isPending, error, refetch } = useAdminAuctions()
  const [filter, setFilter] = useState<Filter>('all')
  const [editing, setEditing] = useState<{ auction: AdminAuction | null; key: number } | null>(null)
  const [deleting, setDeleting] = useState<AdminAuction | null>(null)
  const remove = useAdminMutation<string>((id) => ({ method: 'DELETE', path: `/auctions/${id}` }), {
    success: 'Auction deleted',
  })

  const rows = (data ?? []).filter((a) => filter === 'all' || a.status === filter)
  const count = (s: AuctionStatus) => data?.filter((a) => a.status === s).length ?? 0

  return (
    <>
      <AdminPageHeader
        title="Auctions"
        description="Create, schedule and edit what's up for auction."
        actions={
          <Button onClick={() => setEditing({ auction: null, key: Date.now() })}>
            <Plus /> New auction
          </Button>
        }
      />

      <SegmentedControl<Filter>
        label="Filter auctions by status"
        className="mb-4"
        value={filter}
        onChange={setFilter}
        options={[
          { value: 'all', label: 'All' },
          { value: 'LIVE', label: `Live · ${count('LIVE')}` },
          { value: 'UPCOMING', label: `Upcoming · ${count('UPCOMING')}` },
          { value: 'ENDED', label: `Ended · ${count('ENDED')}` },
        ]}
      />

      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Gavel} title="Nothing here">
          Create an auction to get bidding started.
        </EmptyState>
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Item</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="hidden md:table-cell">Starts</TableHead>
                <TableHead className="hidden md:table-cell">Ends</TableHead>
                <TableHead className="text-right">Current bid</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Bids</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((a) => (
                <TableRow key={a.id}>
                  <TableCell className="max-w-64">
                    <Link
                      to={path(`/auctions/${a.id}`)}
                      className="block truncate font-medium hover:underline"
                    >
                      {a.title}
                    </Link>
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {a.category} <TeamTag team={a.team} />
                    </span>
                  </TableCell>
                  <TableCell>
                    <StatusBadge auction={a} />
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {formatDateTime(a.startsAt)}
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                    {formatDateTime(a.endsAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    {a.currentBid !== null ? (
                      <CreditAmount value={a.currentBid} />
                    ) : (
                      <span className="text-sm text-muted-foreground">
                        from <CreditAmount value={a.startingBid} className="font-normal" />
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="tabular hidden text-right sm:table-cell">
                    {a.bidCount}
                  </TableCell>
                  <TableCell>
                    {a.status !== 'ENDED' && (
                      <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                          <Button variant="ghost" size="icon" aria-label={`Actions for ${a.title}`}>
                            <MoreHorizontal />
                          </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                          <DropdownMenuItem
                            onSelect={() => setEditing({ auction: a, key: Date.now() })}
                          >
                            <Pencil /> Edit
                          </DropdownMenuItem>
                          {a.status === 'UPCOMING' && (
                            <DropdownMenuItem variant="destructive" onSelect={() => setDeleting(a)}>
                              <Trash2 /> Delete
                            </DropdownMenuItem>
                          )}
                        </DropdownMenuContent>
                      </DropdownMenu>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {editing && (
        <AuctionFormDialog
          key={editing.key}
          auction={editing.auction}
          open
          onOpenChange={(open) => !open && setEditing(null)}
        />
      )}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete “{deleting?.title}”?</AlertDialogTitle>
            <AlertDialogDescription>
              It hasn't started yet, so nobody has bid. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
