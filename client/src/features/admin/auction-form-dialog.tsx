import {
  AUCTION_CATEGORIES,
  type AdminAuction,
  type CreateAuctionInput,
} from '@auction-house/shared'
import { Loader2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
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
import { Textarea } from '@/components/ui/textarea'
import { swatch } from '@/components/app/palette'
import { cn } from '@/lib/utils'
import { ApiError, firstLine } from '@/lib/api'
import { serverNow } from '@/lib/clock'
import { fromLocalInput, toLocalInput } from '@/lib/format'
import { FormField } from './form-field'
import { useAdminMutation, useTeams } from './queries'

const HOUR = 3_600_000

const blank = () => {
  const start = Math.ceil(serverNow() / (15 * 60_000)) * 15 * 60_000
  return {
    title: '',
    description: '',
    category: 'Tech' as string,
    teamId: '',
    marketValue: '',
    startingBid: '',
    startsAt: toLocalInput(new Date(start)),
    endsAt: toLocalInput(new Date(start + 24 * HOUR)),
  }
}

const fromAuction = (a: AdminAuction) => ({
  title: a.title,
  description: a.description,
  category: a.category,
  teamId: a.team.id,
  marketValue: String(a.marketValue),
  startingBid: String(a.startingBid),
  startsAt: toLocalInput(a.startsAt),
  endsAt: toLocalInput(a.endsAt),
})

/** Create a new auction, or edit one that hasn't finished. Remount (via `key`) to reset. */
export function AuctionFormDialog({
  auction,
  open,
  onOpenChange,
}: {
  auction: AdminAuction | null
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const teams = useTeams()
  const [form, setForm] = useState(() => (auction ? fromAuction(auction) : blank()))
  const [error, setError] = useState<string | null>(null)
  const set = (field: keyof typeof form) => (value: string) =>
    setForm((f) => ({ ...f, [field]: value }))

  const startLocked = auction?.status === 'LIVE'
  const bidLocked = (auction?.bidCount ?? 0) > 0

  const save = useAdminMutation<CreateAuctionInput, AdminAuction>(
    (input) =>
      auction
        ? { method: 'PATCH', path: `/auctions/${auction.id}`, body: input }
        : { method: 'POST', path: '/auctions', body: input },
    {
      success: (a) =>
        auction
          ? `Saved “${a.title}”`
          : `“${a.title}” is ${a.status === 'LIVE' ? 'live' : 'scheduled'}`,
      inlineErrors: true,
    },
  )

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    setError(null)
    const startsAt = fromLocalInput(form.startsAt)
    const endsAt = fromLocalInput(form.endsAt)
    if (!form.teamId) return setError('Choose the team this auction is for')
    if (!startsAt || !endsAt) return setError('Pick a start and end time')
    if (Date.parse(endsAt) <= Date.parse(startsAt))
      return setError('The auction must end after it starts')
    if (Date.parse(endsAt) <= serverNow()) return setError('The end time is in the past')
    save.mutate(
      {
        title: form.title.trim(),
        description: form.description.trim(),
        category: form.category as CreateAuctionInput['category'],
        teamId: form.teamId,
        marketValue: Number(form.marketValue),
        startingBid: Number(form.startingBid),
        startsAt,
        endsAt,
      },
      {
        onSuccess: () => onOpenChange(false),
        onError: (e) => setError(e instanceof ApiError ? firstLine(e.message) : 'Could not save'),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{auction ? 'Edit auction' : 'New auction'}</DialogTitle>
            <DialogDescription>
              {auction
                ? bidLocked
                  ? 'People have bid on this, so its team, start time and starting bid are fixed.'
                  : 'Changes show up for everyone straight away.'
                : 'Starts live immediately if the start time has already passed.'}
            </DialogDescription>
          </DialogHeader>

          <FormField id="a-title" label="Title">
            <Input
              id="a-title"
              value={form.title}
              onChange={(e) => set('title')(e.target.value)}
              required
              minLength={3}
              maxLength={120}
            />
          </FormField>
          <FormField id="a-desc" label="Description">
            <Textarea
              id="a-desc"
              rows={3}
              value={form.description}
              onChange={(e) => set('description')(e.target.value)}
              required
              minLength={10}
              maxLength={2000}
            />
          </FormField>

          <FormField id="a-team" label="Team">
            {teams.data && teams.data.length === 0 ? (
              <p className="rounded-md border border-dashed p-3 text-sm text-muted-foreground">
                Only one team can bid on each auction. Create a team on the Teams page first.
              </p>
            ) : (
              <Select value={form.teamId} onValueChange={set('teamId')} disabled={bidLocked}>
                <SelectTrigger id="a-team" className="w-full">
                  <SelectValue placeholder="Who can bid on this?" />
                </SelectTrigger>
                <SelectContent>
                  {teams.data?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      <span
                        className={cn('size-2 rounded-full', swatch(t.color).solid)}
                        aria-hidden
                      />
                      {t.name}
                      <span className="text-muted-foreground">
                        {t.members.length} {t.members.length === 1 ? 'member' : 'members'}
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </FormField>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="a-cat" label="Category">
              <Select value={form.category} onValueChange={set('category')}>
                <SelectTrigger id="a-cat" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {AUCTION_CATEGORIES.map((c) => (
                    <SelectItem key={c} value={c}>
                      {c}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            <FormField id="a-value" label="Market value">
              <Input
                id="a-value"
                type="number"
                inputMode="numeric"
                min={1}
                max={1_000_000}
                required
                value={form.marketValue}
                onChange={(e) => set('marketValue')(e.target.value)}
              />
            </FormField>
            <FormField id="a-start-bid" label="Starting bid">
              <Input
                id="a-start-bid"
                type="number"
                inputMode="numeric"
                min={1}
                max={1_000_000}
                required
                disabled={bidLocked}
                value={form.startingBid}
                onChange={(e) => set('startingBid')(e.target.value)}
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="a-starts" label="Starts">
              <Input
                id="a-starts"
                type="datetime-local"
                required
                disabled={startLocked}
                value={form.startsAt}
                onChange={(e) => set('startsAt')(e.target.value)}
              />
            </FormField>
            <FormField id="a-ends" label="Ends">
              <Input
                id="a-ends"
                type="datetime-local"
                required
                value={form.endsAt}
                onChange={(e) => set('endsAt')(e.target.value)}
              />
            </FormField>
          </div>

          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="ghost" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}
              {auction ? 'Save changes' : 'Create auction'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
