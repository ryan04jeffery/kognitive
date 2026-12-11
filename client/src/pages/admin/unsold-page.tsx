import type { AdminAuction, AdminUser } from '@auction-house/shared'
import { CheckCircle2, Loader2, Repeat, UserRoundCheck } from 'lucide-react'
import { useState } from 'react'
import { ItemArt } from '@/components/app/item-art'
import { CreditAmount } from '@/components/app/credit-amount'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { FormField } from '@/features/admin/form-field'
import { useAdminAuctions, useAdminMutation, useAdminUsers } from '@/features/admin/queries'
import { ApiError, firstLine } from '@/lib/api'
import { serverNow } from '@/lib/clock'
import { formatAmount, formatDateTime, fromLocalInput, toLocalInput } from '@/lib/format'
import { AdminPageHeader } from './admin-layout'

type Action = { kind: 'relist' | 'reassign'; auction: AdminAuction }

export function UnsoldPage() {
  const { data, isPending, error, refetch } = useAdminAuctions()
  const [action, setAction] = useState<Action | null>(null)

  const unsold = data?.filter((a) => a.resolution === 'UNSOLD') ?? []
  const handled =
    data?.filter((a) => a.resolution === 'RELISTED' || a.resolution === 'REASSIGNED') ?? []

  return (
    <>
      <AdminPageHeader
        title="Unsold items"
        description="Auctions that ended without a bid. Put them up again, or give them to someone."
      />
      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-64 rounded-lg" />
      ) : unsold.length === 0 ? (
        <EmptyState icon={CheckCircle2} title="All caught up">
          Every finished auction found a winner or has been dealt with.
        </EmptyState>
      ) : (
        <div className="grid gap-3">
          {unsold.map((a) => (
            <Card key={a.id} className="py-0">
              <CardContent className="flex flex-wrap items-center gap-4 p-4">
                <ItemArt
                  imageUrl={a.imageUrl}
                  category={a.category}
                  title={a.title}
                  className="size-14 shrink-0 rounded-lg"
                  iconClassName="size-6"
                />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{a.title}</p>
                  <p className="text-sm text-muted-foreground">
                    {a.category} · ended {formatDateTime(a.endsAt)} · started at{' '}
                    {formatAmount(a.startingBid)}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    onClick={() => setAction({ kind: 'relist', auction: a })}
                  >
                    <Repeat /> Relist
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => setAction({ kind: 'reassign', auction: a })}
                  >
                    <UserRoundCheck /> Reassign
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {handled.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-sm font-semibold text-muted-foreground">Already handled</h2>
          <ul className="divide-y rounded-lg border">
            {handled.map((a) => (
              <li key={a.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm">
                <span className="truncate">{a.title}</span>
                {a.resolution === 'REASSIGNED' ? (
                  <Badge variant="secondary">Given to {a.winner?.displayName}</Badge>
                ) : (
                  <Badge variant="secondary">Relisted</Badge>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {action?.kind === 'relist' && (
        <RelistDialog auction={action.auction} onClose={() => setAction(null)} />
      )}
      {action?.kind === 'reassign' && (
        <ReassignDialog auction={action.auction} onClose={() => setAction(null)} />
      )}
    </>
  )
}

function RelistDialog({ auction, onClose }: { auction: AdminAuction; onClose: () => void }) {
  const [startsAt, setStartsAt] = useState(() => toLocalInput(new Date(serverNow())))
  const [endsAt, setEndsAt] = useState(() => toLocalInput(new Date(serverNow() + 24 * 3_600_000)))
  const [startingBid, setStartingBid] = useState(String(auction.startingBid))
  const [error, setError] = useState<string | null>(null)
  const relist = useAdminMutation<object>(
    (body) => ({ method: 'POST', path: `/auctions/${auction.id}/relist`, body }),
    { success: `“${auction.title}” is back up for auction`, inlineErrors: true },
  )

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const start = fromLocalInput(startsAt)
    const end = fromLocalInput(endsAt)
    if (!start || !end) return setError('Pick a start and end time')
    relist.mutate(
      { startsAt: start, endsAt: end, startingBid: Number(startingBid) },
      {
        onSuccess: onClose,
        onError: (err) =>
          setError(err instanceof ApiError ? firstLine(err.message) : 'Could not relist'),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Relist “{auction.title}”</DialogTitle>
            <DialogDescription>
              Creates a fresh auction for the same item. A lower starting bid might help.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="r-start" label="Starts">
              <Input
                id="r-start"
                type="datetime-local"
                value={startsAt}
                onChange={(e) => setStartsAt(e.target.value)}
                required
              />
            </FormField>
            <FormField id="r-end" label="Ends">
              <Input
                id="r-end"
                type="datetime-local"
                value={endsAt}
                onChange={(e) => setEndsAt(e.target.value)}
                required
              />
            </FormField>
          </div>
          <FormField
            id="r-bid"
            label="Starting bid"
            hint={`Was ${formatAmount(auction.startingBid)}`}
          >
            <Input
              id="r-bid"
              type="number"
              min={1}
              value={startingBid}
              onChange={(e) => setStartingBid(e.target.value)}
              required
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={relist.isPending}>
              {relist.isPending && <Loader2 className="animate-spin" />} Relist
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function ReassignDialog({ auction, onClose }: { auction: AdminAuction; onClose: () => void }) {
  const users = useAdminUsers()
  const bidders = (users.data ?? []).filter(
    (u: AdminUser) => u.role === 'USER' && u.team?.id === auction.team.id,
  )
  const [userId, setUserId] = useState('')
  const [price, setPrice] = useState(String(auction.startingBid))
  const [error, setError] = useState<string | null>(null)
  const chosen = bidders.find((u) => u.id === userId)
  const reassign = useAdminMutation<{ userId: string; price: number }>(
    (body) => ({ method: 'POST', path: `/auctions/${auction.id}/reassign`, body }),
    {
      success: (_r, v) =>
        `Given to ${bidders.find((u) => u.id === v.userId)?.displayName ?? 'bidder'}`,
      inlineErrors: true,
    },
  )

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!userId) return setError('Choose who gets it')
    reassign.mutate(
      { userId, price: Number(price) },
      {
        onSuccess: onClose,
        onError: (err) =>
          setError(err instanceof ApiError ? firstLine(err.message) : 'Could not reassign'),
      },
    )
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Reassign “{auction.title}”</DialogTitle>
            <DialogDescription>
              Give the item to someone in {auction.team.name} for a set price. It's charged like a
              winning bid and shows up in their wins.
            </DialogDescription>
          </DialogHeader>
          <FormField id="ra-user" label="Bidder">
            <Select value={userId} onValueChange={setUserId}>
              <SelectTrigger id="ra-user" className="w-full">
                <SelectValue placeholder={users.isPending ? 'Loading…' : 'Choose a bidder'} />
              </SelectTrigger>
              <SelectContent>
                {bidders.map((u) => (
                  <SelectItem key={u.id} value={u.id}>
                    {u.displayName} · {formatAmount(u.availableBalance)} available
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </FormField>
          <FormField
            id="ra-price"
            label="Price"
            hint={
              chosen ? (
                <>
                  They have <CreditAmount value={chosen.availableBalance} /> available
                </>
              ) : undefined
            }
          >
            <Input
              id="ra-price"
              type="number"
              min={0}
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </FormField>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={reassign.isPending}>
              {reassign.isPending && <Loader2 className="animate-spin" />} Reassign
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
