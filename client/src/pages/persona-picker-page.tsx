import type { Persona } from '@auction-house/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Loader2 } from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/app/logo'
import { ErrorState } from '@/components/app/page-states'
import { swatch } from '@/components/app/palette'
import { ThemeToggle } from '@/components/app/theme-toggle'
import { UserAvatar } from '@/components/app/user-avatar'
import { Button } from '@/components/ui/button'
import { usePersonas } from '@/features/demo/queries'
import { useSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Demo sign-in: pick who to be. */
export function PersonaPickerPage() {
  const { signIn } = useSession()
  const personas = usePersonas()
  const choose = useMutation({
    mutationFn: (persona: Persona) => signIn(persona.id),
    onError: (error) =>
      toast.error('Could not sign in', {
        description: error instanceof ApiError ? error.message : undefined,
      }),
  })

  const admins = personas.data?.filter((p) => p.role === 'ADMIN') ?? []
  const groups = groupByTeam(personas.data?.filter((p) => p.role === 'USER') ?? [])
  const row = (p: Persona) => (
    <PersonaRow
      key={p.id}
      persona={p}
      onChoose={choose.mutate}
      disabled={choose.isPending}
      loading={choose.isPending && choose.variables?.id === p.id}
    />
  )

  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex h-16 max-w-3xl items-center justify-between px-4 sm:px-6">
        <Link
          to="/"
          className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo />
        </Link>
        <ThemeToggle />
      </header>

      <main className="mx-auto max-w-3xl px-4 pt-8 pb-20 sm:px-6 sm:pt-14">
        <h1 className="text-4xl leading-tight font-bold sm:text-5xl">Who are you today?</h1>
        <p className="mt-3 max-w-xl text-lg text-pretty text-muted-foreground">
          Everyone here lives in your private sandbox. Start as the admin to see how auctions are
          run, then switch to a bidder. Bidders can only bid on their own team’s lots.
        </p>

        {personas.error instanceof ApiError && personas.error.code === 'SANDBOX_NOT_FOUND' ? (
          <SandboxGone />
        ) : personas.isError ? (
          <div className="mt-10">
            <ErrorState message={personas.error.message} onRetry={() => personas.refetch()} />
          </div>
        ) : personas.isPending ? (
          <div className="mt-10 divide-y border-y">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="flex h-16 items-center gap-3">
                <div className="size-9 animate-pulse rounded-full bg-muted" />
                <div className="h-4 w-40 animate-pulse rounded bg-muted" />
              </div>
            ))}
          </div>
        ) : (
          <>
            <Group title="Runs the auctions">{admins.map(row)}</Group>
            {groups.map(({ team, people }) => (
              <Group
                key={team?.id ?? 'none'}
                title={team ? team.name : 'No team yet'}
                dot={team ? swatch(team.color).solid : undefined}
              >
                {people.map(row)}
              </Group>
            ))}
          </>
        )}
      </main>
    </div>
  )
}

function groupByTeam(people: Persona[]) {
  const groups = new Map<string, { team: Persona['team']; people: Persona[] }>()
  for (const p of people) {
    const key = p.team?.id ?? ''
    const group = groups.get(key) ?? { team: p.team, people: [] }
    group.people.push(p)
    groups.set(key, group)
  }
  // Teams first, alphabetically; people without a team last.
  return [...groups.values()].sort((a, b) =>
    !a.team ? 1 : !b.team ? -1 : a.team.name.localeCompare(b.team.name),
  )
}

function Group({
  title,
  dot,
  children,
}: {
  title: string
  dot?: string
  children: React.ReactNode
}) {
  return (
    <section className="mt-10">
      <h2 className="flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
        {dot && <span className={cn('size-2 rounded-full', dot)} aria-hidden />}
        {title}
      </h2>
      <ul className="mt-3 divide-y border-y">{children}</ul>
    </section>
  )
}

function PersonaRow({
  persona,
  onChoose,
  disabled,
  loading,
}: {
  persona: Persona
  onChoose: (persona: Persona) => void
  disabled: boolean
  loading: boolean
}) {
  return (
    <li>
      <button
        type="button"
        onClick={() => onChoose(persona)}
        disabled={disabled}
        className="group flex min-h-16 w-full cursor-pointer items-center gap-3 px-1 py-3 text-left transition-colors hover:bg-secondary/60 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:opacity-60"
      >
        <UserAvatar user={persona} size="md" />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{persona.displayName}</span>
          <span className="block truncate text-sm text-muted-foreground">
            {persona.role === 'ADMIN'
              ? 'Admin: creates lots, manages teams and balances'
              : persona.email}
          </span>
        </span>
        <span className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors group-hover:text-foreground">
          <span className="hidden sm:inline">Continue</span>
          {loading ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
          )}
        </span>
      </button>
    </li>
  )
}

function SandboxGone() {
  return (
    <div className="mt-10 border-y py-10">
      <h2 className="font-display text-2xl font-bold">This sandbox has expired</h2>
      <p className="mt-2 max-w-md text-muted-foreground">
        Sandboxes are cleared after a day without visitors, or when someone resets them. Starting a
        new one takes a second.
      </p>
      <Button asChild className="mt-6">
        <Link to="/">Start a new sandbox</Link>
      </Button>
    </div>
  )
}
