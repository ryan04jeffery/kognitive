import type { SandboxInfo } from '@kognitive/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Bot,
  Coins,
  ExternalLink,
  LayoutDashboard,
  Loader2,
  MessagesSquare,
  ShieldCheck,
  Sparkles,
  SquareDashed,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/app/logo'
import { ThemeToggle } from '@/components/app/theme-toggle'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { REPO_URL } from '@/lib/links'

const features = [
  {
    icon: Coins,
    title: 'All-or-nothing bidding',
    body: 'Every bid is your entire balance. Get outbid and it comes straight back. Simultaneous bids are resolved safely, never double-spent.',
  },
  {
    icon: MessagesSquare,
    title: 'Live everything',
    body: 'Prices, outbid alerts, team chat and announcements arrive instantly over WebSockets, in every open tab.',
  },
  {
    icon: ShieldCheck,
    title: 'Your own sandbox',
    body: 'Each visitor gets a private copy seeded with realistic data. Nothing you do affects anyone else.',
  },
  {
    icon: LayoutDashboard,
    title: 'Admin dashboard',
    body: 'Run the auction: schedule items, manage teams and balances, moderate reviews, and watch the analytics move.',
  },
  {
    icon: Bot,
    title: 'Simulated bidders',
    body: 'A few bots bid and chat while you have the sandbox open, so there is always something happening.',
  },
  {
    icon: Sparkles,
    title: 'Demo controls',
    body: 'Fast-forward time to see auctions settle, open a second tab as another person, or reset and start over.',
  },
]

const steps = [
  ['Pick a persona', 'Start as the admin, Morgan, or jump in as one of the bidders.'],
  ['Open a second tab', 'Use the Demo menu to open another persona and bid against yourself.'],
  ['Skip ahead', 'Fast-forward to the next auction ending and watch it settle live.'],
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
              Source on GitHub <ExternalLink />
            </a>
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <main>
        <section className="relative overflow-hidden">
          <div
            aria-hidden
            className="pointer-events-none absolute inset-x-0 -top-40 -z-10 mx-auto h-[32rem] max-w-4xl rounded-full bg-gradient-to-br from-primary/20 via-violet-300/20 to-sky-200/20 blur-3xl dark:from-primary/15 dark:via-violet-500/10 dark:to-sky-500/10"
          />
          <div className="mx-auto max-w-3xl px-4 pt-16 pb-20 text-center sm:px-6 sm:pt-24">
            <p className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 text-xs font-medium text-muted-foreground shadow-sm">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />A 2026 rebuild of a
              university team project
            </p>
            <h1 className="mt-6 text-4xl font-bold tracking-tight text-balance sm:text-6xl">
              Real-time team auctions, <span className="text-primary">all-or-nothing.</span>
            </h1>
            <p className="mx-auto mt-5 max-w-xl text-lg text-pretty text-muted-foreground">
              Teams bid KogBucks on prizes, and every bid is everything you have. Get a private
              sandbox of your own and try it as the admin and as the bidders.
            </p>

            {current.data && (
              <div className="mx-auto mt-8 flex max-w-md flex-wrap items-center justify-between gap-3 rounded-xl border bg-card p-4 text-left shadow-sm">
                <div>
                  <p className="font-medium">Welcome back</p>
                  <p className="text-sm text-muted-foreground">
                    Your sandbox is still here (kept{' '}
                    {formatRelative(Date.parse(current.data.expiresAt), now).replace(
                      /^in /,
                      'for ',
                    )}
                    ).
                  </p>
                </div>
                <Button asChild>
                  <Link to={`/s/${current.data.sandboxId}`}>
                    Continue <ArrowRight />
                  </Link>
                </Button>
              </div>
            )}

            <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
              <Button
                size="lg"
                variant={current.data ? 'outline' : 'default'}
                onClick={() => create.mutate('DEMO')}
                disabled={create.isPending}
              >
                {pending('DEMO') ? <Loader2 className="animate-spin" /> : <Sparkles />}
                {current.data ? 'Start a new demo' : 'Explore the live demo'}
              </Button>
              <Button
                size="lg"
                variant="outline"
                onClick={() => create.mutate('BLANK')}
                disabled={create.isPending}
              >
                {pending('BLANK') ? <Loader2 className="animate-spin" /> : <SquareDashed />}
                Start from scratch
              </Button>
            </div>
            <p className="mt-3 text-xs text-muted-foreground">
              No sign-up. Sandboxes are deleted after 24 hours without a visit.
            </p>
          </div>
        </section>

        <section aria-labelledby="features-heading" className="border-t bg-muted/30">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6">
            <h2 id="features-heading" className="text-center text-2xl font-semibold tracking-tight">
              What's inside
            </h2>
            <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {features.map(({ icon: Icon, title, body }) => (
                <div key={title} className="rounded-xl border bg-card p-5 shadow-sm">
                  <span className="flex size-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Icon className="size-5" />
                  </span>
                  <h3 className="mt-4 font-semibold">{title}</h3>
                  <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="steps-heading" className="mx-auto max-w-4xl px-4 py-16 sm:px-6">
          <h2 id="steps-heading" className="text-center text-2xl font-semibold tracking-tight">
            A good five minutes
          </h2>
          <ol className="mt-10 grid gap-6 sm:grid-cols-3">
            {steps.map(([title, body], i) => (
              <li key={title} className="text-center">
                <span className="tabular mx-auto flex size-9 items-center justify-center rounded-full border bg-card font-semibold">
                  {i + 1}
                </span>
                <h3 className="mt-3 font-semibold">{title}</h3>
                <p className="mt-1 text-sm text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
        </section>
      </main>

      <footer className="border-t">
        <div className="mx-auto max-w-6xl px-4 py-8 text-sm text-muted-foreground sm:px-6">
          <p className="max-w-2xl">
            Kognitive Auction was a 2025–26 university team project. The original code was lost;
            this is a 2026 rebuild from my knowledge of the original, made with AI assistance and
            improved along the way.{' '}
            <a
              href={REPO_URL}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              Read the code and the full story on GitHub
            </a>
            .
          </p>
        </div>
      </footer>
    </div>
  )
}
