import { personaSchema, type Persona } from '@kognitive/shared'
import { useMutation, useQuery } from '@tanstack/react-query'
import { ArrowRight, Loader2, ShieldCheck } from 'lucide-react'
import { toast } from 'sonner'
import { z } from 'zod'
import { Logo } from '@/components/app/logo'
import { ErrorState } from '@/components/app/page-states'
import { swatch } from '@/components/app/palette'
import { UserAvatar } from '@/components/app/user-avatar'
import { useSession } from '@/features/session/session'
import { api, ApiError, sandboxPath } from '@/lib/api'
import { cn } from '@/lib/utils'

/**
 * Demo sign-in: pick who to be. (Email one-time codes, as in the original app, arrive in phase 5.)
 */
export function PersonaPickerPage() {
  const { sandboxId, signIn } = useSession()
  const personas = useQuery({
    queryKey: ['personas', sandboxId],
    queryFn: async ({ signal }) =>
      z.array(personaSchema).parse(await api(sandboxPath(sandboxId, '/personas'), { signal })),
  })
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

        {personas.isError ? (
          <div className="mt-8">
            <ErrorState
              message="This sandbox may have expired."
              onRetry={() => personas.refetch()}
            />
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
