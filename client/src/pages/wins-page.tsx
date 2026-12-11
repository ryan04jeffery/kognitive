import type { DeliveryMethod, Win } from '@auction-house/shared'
import { Bike, Loader2, MapPin, Trophy } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { ItemArt } from '@/components/app/item-art'
import { CreditAmount } from '@/components/app/credit-amount'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { StarPicker, Stars } from '@/components/app/stars'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Separator } from '@/components/ui/separator'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useSignedInSession } from '@/features/session/session'
import { useCreateReview, useSetDelivery, useWins } from '@/features/wins/queries'
import { ApiError, firstLine } from '@/lib/api'
import { formatDateTime } from '@/lib/format'

export function WinsPage() {
  const { path } = useSignedInSession()
  const { data, isPending, error, refetch } = useWins()

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">My wins</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        Choose how you'd like each item delivered, and tell others what you thought.
      </p>
      <div className="mt-6">
        {error ? (
          <ErrorState message={error.message} onRetry={() => void refetch()} />
        ) : isPending ? (
          <Skeleton className="h-56 rounded-lg" />
        ) : data.length === 0 ? (
          <EmptyState icon={Trophy} title="No wins yet">
            When an auction you're leading ends, it lands here.{' '}
            <Link to={path()} className="font-medium text-primary hover:underline">
              Find something to bid on
            </Link>
          </EmptyState>
        ) : (
          <div className="grid gap-4">
            {data.map((win) => (
              <WinCard key={win.orderId} win={win} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function WinCard({ win }: { win: Win }) {
  const { path } = useSignedInSession()
  return (
    <Card className="py-0">
      <CardContent className="p-0">
        <div className="flex gap-4 p-4">
          <ItemArt
            imageUrl={win.auction.imageUrl}
            category={win.auction.category}
            title={win.auction.title}
            className="size-16 shrink-0 rounded-lg"
            iconClassName="size-7"
          />
          <div className="min-w-0 flex-1">
            <h2 className="font-medium">
              <Link to={path(`/auctions/${win.auction.id}`)} className="hover:underline">
                {win.auction.title}
              </Link>
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-sm text-muted-foreground">
              <CreditAmount value={win.amount} className="text-foreground" />
              <span>· {formatDateTime(win.createdAt)}</span>
              {win.resolution === 'REASSIGNED' && (
                <Badge variant="secondary">Assigned by admin</Badge>
              )}
            </p>
          </div>
        </div>
        <Separator />
        <div className="grid gap-6 p-4 md:grid-cols-2">
          <DeliveryForm win={win} />
          <ReviewForm win={win} />
        </div>
      </CardContent>
    </Card>
  )
}

function DeliveryForm({ win }: { win: Win }) {
  const [method, setMethod] = useState<DeliveryMethod | ''>(win.deliveryMethod ?? '')
  const [note, setNote] = useState(win.deliveryNote ?? '')
  const [error, setError] = useState<string | null>(null)
  const save = useSetDelivery()
  const dirty =
    method !== (win.deliveryMethod ?? '') ||
    (method === 'COURIER' && note.trim() !== (win.deliveryNote ?? ''))

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!method) return
    setError(null)
    save.mutate(
      {
        orderId: win.orderId,
        choice: { method, note: method === 'COURIER' ? note.trim() : undefined },
      },
      {
        onSuccess: () => toast.success(method === 'PICKUP' ? 'Pickup it is' : 'Courier booked'),
        onError: (err) =>
          setError(err instanceof ApiError ? firstLine(err.message) : 'Could not save'),
      },
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="text-sm font-semibold">Delivery</h3>
      <RadioGroup
        value={method}
        onValueChange={(v) => setMethod(v as DeliveryMethod)}
        className="gap-2"
      >
        <Label
          htmlFor={`${win.orderId}-pickup`}
          className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
        >
          <RadioGroupItem id={`${win.orderId}-pickup`} value="PICKUP" />
          <MapPin className="size-4 text-muted-foreground" />
          <span>
            <span className="font-medium">Pick up</span>{' '}
            <span className="text-muted-foreground">from the student union desk</span>
          </span>
        </Label>
        <Label
          htmlFor={`${win.orderId}-courier`}
          className="flex cursor-pointer items-center gap-3 rounded-lg border p-3 font-normal has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:bg-primary/5"
        >
          <RadioGroupItem id={`${win.orderId}-courier`} value="COURIER" />
          <Bike className="size-4 text-muted-foreground" />
          <span>
            <span className="font-medium">Campus courier</span>{' '}
            <span className="text-muted-foreground">to your door</span>
          </span>
        </Label>
      </RadioGroup>
      {method === 'COURIER' && (
        <div>
          <Label htmlFor={`${win.orderId}-note`} className="mb-1.5">
            Address or drop-off note
          </Label>
          <Textarea
            id={`${win.orderId}-note`}
            rows={2}
            maxLength={300}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="e.g. Residence B, room 214"
          />
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="sm" disabled={!method || !dirty || save.isPending}>
        {save.isPending && <Loader2 className="animate-spin" />}
        {win.deliveryMethod ? 'Update delivery' : 'Confirm delivery'}
      </Button>
    </form>
  )
}

const reviewStatusCopy = {
  PENDING: 'Waiting for an admin to approve it',
  APPROVED: 'Published on the item page',
  REJECTED: 'Not published',
} as const

function ReviewForm({ win }: { win: Win }) {
  const [rating, setRating] = useState(0)
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | null>(null)
  const create = useCreateReview()

  if (win.review) {
    return (
      <div className="space-y-2">
        <h3 className="text-sm font-semibold">Your review</h3>
        <Stars rating={win.review.rating} />
        <p className="text-sm whitespace-pre-line">{win.review.body}</p>
        <p className="text-xs text-muted-foreground">{reviewStatusCopy[win.review.status]}</p>
      </div>
    )
  }

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (rating === 0) return setError('Pick a star rating')
    if (body.trim().length < 10) return setError('Write at least a sentence (10+ characters)')
    setError(null)
    create.mutate(
      { orderId: win.orderId, review: { rating, body: body.trim() } },
      {
        onSuccess: () => toast.success('Thanks! Your review is waiting for approval.'),
        onError: (err) =>
          setError(err instanceof ApiError ? firstLine(err.message) : 'Could not send'),
      },
    )
  }

  return (
    <form onSubmit={submit} className="space-y-3">
      <h3 className="text-sm font-semibold">Leave a review</h3>
      <StarPicker value={rating} onChange={setRating} />
      <Textarea
        aria-label="Review"
        rows={3}
        maxLength={1000}
        value={body}
        onChange={(e) => setBody(e.target.value)}
        placeholder="How was it? Condition, usefulness, would you bid again?"
      />
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" size="sm" variant="outline" disabled={create.isPending}>
        {create.isPending && <Loader2 className="animate-spin" />} Submit review
      </Button>
    </form>
  )
}
