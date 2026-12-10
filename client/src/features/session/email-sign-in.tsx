import type { RequestLoginCodeResponse } from '@kognitive/shared'
import { ArrowLeft, Inbox, Loader2, Mail } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, ApiError, firstLine, sandboxPath } from '@/lib/api'
import { useSession } from './session'

/**
 * The original app's sign-in: enter your email, get a one-time code. The demo has no mail server,
 * so the code is shown in a "demo inbox" right here instead.
 */
export function EmailSignIn() {
  const { sandboxId, signInWithCode } = useSession()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState<RequestLoginCodeResponse | null>(null)
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (action: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    try {
      await action()
    } catch (err) {
      setError(err instanceof ApiError ? firstLine(err.message) : 'Something went wrong')
    } finally {
      setBusy(false)
    }
  }

  const requestCode = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      const res = await api<RequestLoginCodeResponse>(sandboxPath(sandboxId, '/login-codes'), {
        method: 'POST',
        body: { email: email.trim() },
      })
      setSent(res)
      setCode('')
    })
  }

  const verify = (e: React.FormEvent) => {
    e.preventDefault()
    void run(async () => {
      await signInWithCode(email.trim(), code)
    })
  }

  if (!sent) {
    return (
      <form onSubmit={requestCode} className="space-y-3">
        <Label htmlFor="signin-email">Email</Label>
        <div className="flex gap-2">
          <Input
            id="signin-email"
            type="email"
            autoComplete="email"
            placeholder="alice@kognitive.demo"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
          <Button type="submit" disabled={busy}>
            {busy ? <Loader2 className="animate-spin" /> : <Mail />} Send code
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          Every persona's email ends in <span className="font-medium">@kognitive.demo</span>, e.g.
          alice@ or admin@.
        </p>
        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}
      </form>
    )
  }

  return (
    <form onSubmit={verify} className="space-y-3">
      <div className="rounded-lg border border-dashed bg-muted/40 p-3 text-sm" aria-live="polite">
        <p className="flex items-center gap-2 font-medium">
          <Inbox className="size-4" /> Demo inbox
        </p>
        {sent.demoCode ? (
          <p className="mt-1 text-muted-foreground">
            Your code for {email.trim()} is{' '}
            <span className="tabular font-mono text-base font-semibold tracking-widest text-foreground">
              {sent.demoCode}
            </span>
            . A real deployment would email it to you.
          </p>
        ) : (
          <p className="mt-1 text-muted-foreground">
            Nothing arrived. There's no account with that email in this sandbox.
          </p>
        )}
      </div>
      <Label htmlFor="signin-code">6-digit code</Label>
      <div className="flex gap-2">
        <Input
          id="signin-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          className="tabular font-mono tracking-widest"
          value={code}
          onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
          required
          autoFocus
        />
        <Button type="submit" disabled={busy || code.length !== 6}>
          {busy && <Loader2 className="animate-spin" />} Sign in
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      <Button type="button" variant="link" className="h-auto px-0" onClick={() => setSent(null)}>
        <ArrowLeft /> Use a different email
      </Button>
    </form>
  )
}
