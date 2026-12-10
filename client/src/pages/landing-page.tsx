import type { SandboxInfo } from '@kognitive/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, ArrowUpRight, Loader2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { KogAmount } from '@/components/app/kog-amount'
import { Logo } from '@/components/app/logo'
import { ThemeToggle } from '@/components/app/theme-toggle'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { REPO_URL } from '@/lib/links'

const lots = [
  {
    title: 'Bid in real time',
    body: 'Prices, outbid alerts and team chat update the moment anything happens, in every open tab.',
  },
  {
    title: 'Play both sides',
    body: 'Be the admin, or any of the bidders. Open a second tab as someone else and bid against yourself.',
  },
  {
    title: 'Run the auction',
    body: 'Schedule lots, manage teams and balances, moderate reviews and watch the numbers move.',
  },
  {
    title: 'Never a quiet room',
    body: 'A few simulated bidders keep things busy, and you can skip ahead to watch an auction close.',
  },
]

export function LandingPage() {
  const navigate = useNavigate()
  const now = useServerNow()
  const current = useQuery({
    queryKey: ['current-sandbox'],
    queryFn: async () => {
      // 204 (no sandbox remembered) comes back as undefined.
      return (await api<SandboxInfo | undefined>('/sandboxes/current')) ?? null
    },
    retry: false,
    staleTime: 0,
  })
  const create = useMutation({
    mutationFn: (kind: 'DEMO' | 'BLANK') =>
      api<{ sandboxId: string }>('/sandboxes', { method: 'POST', body: { kind } }),
    onSuccess: ({ sandboxId }) => navigate(`/s/${sandboxId}`),
    onError: (error) =>
      toast.error('Could not create your sandbox', {
        description: error instanceof ApiError ? error.message : undefined,
      }),
  })
  const pending = (kind: 'DEMO' | 'BLANK') => create.isPending && create.variables === kind

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="sm" asChild>
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              GitHub <ArrowUpRight />
            </a>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-4 pt-10 pb-20 sm:px-6 lg:grid-cols-[1.15fr_0.85fr] lg:gap-16 lg:pt-20 lg:pb-28">
          <div>
            <p className="text-xs font-semibold tracking-[0.18em] text-muted-foreground uppercase">
              Live demo · no sign-up
            </p>
            <h1 className="mt-4 text-5xl leading-[1.02] font-bold text-balance sm:text-6xl lg:text-7xl">
              Run a{' '}
              <span className="box-decoration-clone bg-[linear-gradient(transparent_58%,var(--mark)_58%,var(--mark)_92%,transparent_92%)] px-1 dark:bg-[linear-gradient(transparent_62%,color-mix(in_oklch,var(--mark)_70%,transparent)_62%,color-mix(in_oklch,var(--mark)_70%,transparent)_92%,transparent_92%)]">
                live auction
              </span>{' '}
              with your team.
            </h1>
            <p className="mt-6 max-w-lg text-lg leading-relaxed text-pretty text-muted-foreground">
              Teams bid KogBucks on prizes and every price updates the moment someone bids. Open a
              sandbox of your own and try it from both sides of the room: the person running it, and
              the people bidding.
            </p>

            {current.data && (
              <div className="mt-8 flex max-w-lg flex-wrap items-center justify-between gap-3 border-y py-4">
                <p className="text-sm">
                  <span className="font-medium">Your sandbox is still open.</span>{' '}
                  <span className="text-muted-foreground">
                    Kept{' '}
                    {formatRelative(Date.parse(current.data.expiresAt), now).replace(
                      /^in /,
                      'for ',
                    )}
                    .
                  </span>
                </p>
                <Button asChild size="sm">
                  <Link to={`/s/${current.data.sandboxId}`}>
                    Continue <ArrowRight />
                  </Link>
                </Button>
              </div>
            )}

            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Button
                size="lg"
                className="h-12 px-6 text-base"
                variant={current.data ? 'outline' : 'default'}
                onClick={() => create.mutate('DEMO')}
                disabled={create.isPending}
              >
                {current.data ? 'Start a new demo' : 'Open the live demo'}
                {pending('DEMO') ? <Loader2 className="animate-spin" /> : <ArrowRight />}
              </Button>
              <Button
                size="lg"
                variant="ghost"
                className="h-12 text-base"
                onClick={() => create.mutate('BLANK')}
                disabled={create.isPending}
              >
                {pending('BLANK') && <Loader2 className="animate-spin" />}
                Start with an empty one
              </Button>
            </div>
            <p className="mt-4 text-sm text-muted-foreground">
              Your sandbox is private and is deleted after 24 hours without a visit.
            </p>
          </div>

          <LotPreview />
        </section>

        <section aria-labelledby="lots-heading" className="border-t">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-20">
            <h2
              id="lots-heading"
              className="font-display text-3xl font-bold tracking-[-0.02em] sm:text-4xl"
            >
              What you can try
            </h2>
            <ol className="mt-10 grid border-t sm:grid-cols-2">
              {lots.map(({ title, body }, i) => (
                <li
                  key={title}
                  className="grid grid-cols-[3rem_1fr] gap-x-2 border-b py-6 sm:odd:border-r sm:odd:pr-8 sm:even:pl-8"
                >
                  <span className="tabular pt-0.5 text-sm text-muted-foreground">
                    {String(i + 1).padStart(2, '0')}
                  </span>
                  <div>
                    <h3 className="font-semibold">{title}</h3>
                    <p className="mt-1 leading-relaxed text-muted-foreground">{body}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-6 text-sm text-muted-foreground sm:px-6">
          <Logo className="text-foreground" />
          <a
            href={REPO_URL}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 underline-offset-4 hover:text-foreground hover:underline"
          >
            Source on GitHub <ArrowUpRight className="size-3.5" />
          </a>
        </div>
      </footer>
    </div>
  )
}

/** A scripted example lot for the hero. Illustrative only; the real thing is one click away. */
const scriptedBids = [
  { name: 'Lena Fischer', initials: 'LF', amount: 180 },
  { name: 'Bruno Costa', initials: 'BC', amount: 190 },
  { name: 'Hana Sato', initials: 'HS', amount: 220 },
  { name: 'Lena Fischer', initials: 'LF', amount: 230 },
  { name: 'Dev Patel', initials: 'DP', amount: 260 },
  { name: 'Hana Sato', initials: 'HS', amount: 275 },
]

function useReducedMotion() {
  const [reduced] = useState(
    () =>
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  )
  return reduced
}

function LotPreview() {
  const reduced = useReducedMotion()
  const [shown, setShown] = useState(reduced ? scriptedBids.length : 3)

  useEffect(() => {
    if (reduced) return
    const timer = setInterval(() => setShown((n) => (n >= scriptedBids.length ? 3 : n + 1)), 2600)
    return () => clearInterval(timer)
  }, [reduced])

  const visible = scriptedBids.slice(0, shown)
  const latest = visible[visible.length - 1]!
  const history = visible.slice(-4).reverse()

  return (
    <figure
      aria-label="An example auction lot with bids arriving"
      className="relative mx-auto w-full max-w-md lg:rotate-1"
    >
      <div className="overflow-hidden rounded-xl border bg-card shadow-[0_1px_0_0_var(--border),0_24px_48px_-24px_oklch(0.2_0.01_60/0.25)]">
        <div className="flex items-center justify-between border-b px-5 py-3 text-xs">
          <span className="tabular font-semibold tracking-[0.14em] uppercase">Lot 14</span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-live px-2 py-0.5 font-medium text-live-foreground">
            <span className="size-1.5 rounded-full bg-live-foreground" aria-hidden />
            Live · ends in 3m
          </span>
        </div>
        <div className="flex h-40 items-center justify-center border-b bg-secondary bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_14%,transparent)_1px,transparent_1.5px)] bg-[size:16px_16px]">
          <img
            src="/images/concert-tickets.webp"
            alt="Two blue admission tickets"
            width={634}
            height={447}
            className="h-32 w-auto -rotate-3 drop-shadow-[0_6px_10px_oklch(0.2_0.01_60/0.18)]"
          />
        </div>
        <div className="px-5 pt-4 pb-5">
          <p className="text-xs text-muted-foreground uppercase">Experiences</p>
          <p className="font-display text-xl font-bold tracking-[-0.01em]">
            Pair of concert tickets
          </p>
          <div className="mt-3 flex items-end justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Current bid</p>
              <KogAmount
                key={latest.amount}
                value={latest.amount}
                className="text-3xl tracking-tight motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-1"
              />
            </div>
            <p className="text-right text-xs text-muted-foreground">
              {shown} bids
              <br />
              <span className="text-foreground">{latest.name}</span> leading
            </p>
          </div>
          <ol className="mt-4 divide-y border-t text-sm">
            {history.map((bid, i) => (
              <li
                key={`${bid.amount}`}
                className={
                  i === 0
                    ? 'flex items-center justify-between py-2 motion-safe:animate-in motion-safe:fade-in'
                    : 'flex items-center justify-between py-2 text-muted-foreground'
                }
              >
                <span className="flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-full bg-secondary text-[0.65rem] font-semibold text-secondary-foreground">
                    {bid.initials}
                  </span>
                  {bid.name}
                </span>
                <span className={i === 0 ? 'tabular font-semibold' : 'tabular line-through'}>
                  {bid.amount}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </div>
      <figcaption className="sr-only">
        Illustration: bids arrive on a lot and the price updates for everyone watching.
      </figcaption>
    </figure>
  )
}
