import { createSandboxResponseSchema } from '@kognitive/shared'
import { useMutation } from '@tanstack/react-query'
import { Loader2, Sparkles, SquareDashed } from 'lucide-react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Logo } from '@/components/app/logo'
import { Button } from '@/components/ui/button'
import { api, ApiError } from '@/lib/api'

/** Entry point: creates a private sandbox for this visitor. (Full landing page comes in phase 5.) */
export function LandingPage() {
  const navigate = useNavigate()
  const create = useMutation({
    mutationFn: async (kind: 'DEMO' | 'BLANK') =>
      createSandboxResponseSchema.parse(
        await api('/sandboxes', { method: 'POST', body: { kind } }),
      ),
    onSuccess: ({ sandboxId }) => navigate(`/s/${sandboxId}`),
    onError: (error) =>
      toast.error('Could not create your sandbox', {
        description: error instanceof ApiError ? error.message : undefined,
      }),
  })

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-gradient-to-b from-accent/60 to-background px-6">
      <Logo className="text-xl" />
      <h1 className="mt-8 max-w-xl text-center text-4xl font-bold tracking-tight text-balance sm:text-5xl">
        Real-time team auctions, all-or-nothing.
      </h1>
      <p className="mt-4 max-w-md text-center text-muted-foreground">
        Get a private sandbox of your own. Nothing you do affects anyone else.
      </p>
      <div className="mt-8 flex flex-col gap-3 sm:flex-row">
        <Button size="lg" onClick={() => create.mutate('DEMO')} disabled={create.isPending}>
          {create.isPending && create.variables === 'DEMO' ? (
            <Loader2 className="animate-spin" />
          ) : (
            <Sparkles />
          )}
          Explore the live demo
        </Button>
        <Button
          size="lg"
          variant="outline"
          onClick={() => create.mutate('BLANK')}
          disabled={create.isPending}
        >
          {create.isPending && create.variables === 'BLANK' ? (
            <Loader2 className="animate-spin" />
          ) : (
            <SquareDashed />
          )}
          Start from scratch
        </Button>
      </div>
    </main>
  )
}
