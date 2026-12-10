import type { Persona } from '@kognitive/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowRight, Clock, Loader2, Mail, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/app/logo'
import { ErrorState } from '@/components/app/page-states'
import { swatch } from '@/components/app/palette'
import { UserAvatar } from '@/components/app/user-avatar'
import { Button } from '@/components/ui/button'
import { usePersonas } from '@/features/demo/queries'
import { EmailSignIn } from '@/features/session/email-sign-in'
import { useSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

/** Demo sign-in: pick who to be, or use an emailed one-time code as in the original app. */
export function PersonaPickerPage() {
  const { signIn } = useSession()
  const personas = usePersonas()
  const [withEmail, setWithEmail] = useState(false)
  const choose = useMutation({
    mutationFn: (persona: Persona) => signIn(persona.id),
    onError: (error) =>
      toast.error('Could not sign in', {
        description: error instanceof ApiError ? error.message : undefined,
      }),
  })

  const admins = personas.data?.filter((p) => p.role === 'ADMIN') ?? []
  const bidders = personas.data?.filter((p) => p.role === 'USER') ?? []

  return (
    <main className="min-h-screen bg-gradient-to-b from-accent/50 to-background px-4 py-12">
      <div className="mx-auto max-w-2xl">
        <Logo />
        <h1 className="mt-8 text-3xl font-bold tracking-tight">Who would you like to be?</h1>
        <p className="mt-2 text-muted-foreground">
          This sandbox is yours alone. Try the admin side, then a bidder. You can switch any time.
        </p>

        {personas.error instanceof ApiError && personas.error.code === 'SANDBOX_NOT_FOUND' ? (
          <SandboxGone />
        ) : personas.isError ? (
          <div className="mt-8">
            <ErrorState message={personas.error.message} onRetry={() => personas.refetch()} />
          </div>
        ) : personas.isPending ? (
          <div className="mt-8 grid gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }, (_, i) => (
              <div key={i} className="h-[66px] animate-pulse rounded-lg bg-muted" />
            ))}
          </div>
        ) : (
          <>
            <h2 className="mt-8 flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <ShieldCheck className="size-4" /> Administrator
            </h2>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {admins.map((p) => (
                <PersonaButton
                  key={p.id}
                  persona={p}
                  onChoose={choose.mutate}
                  disabled={choose.isPending}
                  loading={choose.isPending && choose.variables?.id === p.id}
                />
              ))}
            </div>
            {bidders.length > 0 && (
              <>
                <h2 className="mt-8 text-sm font-semibold text-muted-foreground">Bidders</h2>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  {bidders.map((p) => (
                    <PersonaButton
                      key={p.id}
                      persona={p}
                      onChoose={choose.mutate}
                      disabled={choose.isPending}
                      loading={choose.isPending && choose.variables?.id === p.id}
                    />
                  ))}
                </div>
              </>
            )}
            <div className="mt-10 rounded-xl border bg-card p-5">
              {withEmail ? (
                <EmailSignIn />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-medium">Prefer the real sign-in flow?</p>
                    <p className="text-sm text-muted-foreground">
                      The original app used one-time email codes. Try it with any persona's email.
                    </p>
                  </div>
                  <Button variant="outline" onClick={() => setWithEmail(true)}>
                    <Mail /> Sign in with email
                  </Button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </main>
  )
}

function PersonaButton({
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
    <button
      type="button"
      onClick={() => onChoose(persona)}
      disabled={disabled}
      className="group flex w-full items-center gap-3 rounded-lg border bg-card p-3 text-left transition hover:border-primary/40 hover:bg-accent/40 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:opacity-60"
    >
      <UserAvatar user={persona} size="md" />
      <span className="min-w-0 flex-1">
        <span className="block truncate font-medium">{persona.displayName}</span>
        {persona.team ? (
          <span
            className={cn(
              'mt-0.5 inline-block rounded-full px-2 py-0.5 text-xs ring-1 ring-inset',
              swatch(persona.team.color).soft,
            )}
          >
            {persona.team.name}
          </span>
        ) : (
          <span className="text-xs text-muted-foreground">{persona.email}</span>
        )}
      </span>
      {loading ? (
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      ) : (
        <ArrowRight className="size-4 text-muted-foreground transition group-hover:translate-x-0.5" />
      )}
    </button>
  )
}

function SandboxGone() {
  return (
    <div className="mt-8 rounded-xl border bg-card p-8 text-center">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full bg-muted">
        <Clock className="size-6 text-muted-foreground" />
      </span>
      <h2 className="mt-4 text-lg font-semibold">This sandbox has expired</h2>
      <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
        Sandboxes are cleared after a day without visitors, or when someone resets them. Starting a
        new one takes a second.
      </p>
      <Button asChild className="mt-5">
        <Link to="/">Start a new sandbox</Link>
      </Button>
    </div>
  )
}
