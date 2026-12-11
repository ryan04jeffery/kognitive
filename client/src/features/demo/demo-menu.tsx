import type { Persona } from '@auction-house/shared'
import {
  Check,
  Clock,
  ExternalLink,
  FastForward,
  FlaskConical,
  Info,
  RotateCcw,
  UserRoundCog,
} from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router'
import { toast } from 'sonner'
import { UserAvatar } from '@/components/app/user-avatar'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useSignedInSession } from '@/features/session/session'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { useFastForward, usePersonas, useResetSandbox, useSandboxInfo, useSetBots } from './queries'
import { welcome } from './welcome-store'

/**
 * Everything that exists only because this is a demo: being someone else (here, or in a new tab),
 * bending time, pausing the bots and starting over.
 */
export function DemoMenu() {
  const { me, path, signIn } = useSignedInSession()
  const navigate = useNavigate()
  const personas = usePersonas()
  const info = useSandboxInfo()
  const fastForward = useFastForward()
  const setBots = useSetBots()
  const reset = useResetSandbox()
  const [confirmReset, setConfirmReset] = useState(false)
  const now = useServerNow()

  const switchTo = async (persona: Persona) => {
    try {
      await signIn(persona.id)
      navigate(path())
      toast.success(`You're now ${persona.displayName}`)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not switch')
    }
  }
  const openInNewTab = (persona: Persona) => {
    window.open(`${path()}?as=${encodeURIComponent(persona.id)}`, '_blank', 'noopener')
  }

  const others = personas.data?.filter((p) => p.id !== me.id) ?? []

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            className="gap-1.5 rounded-full"
            aria-label="Demo controls"
          >
            <FlaskConical />
            <span className="hidden lg:inline">Demo</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="text-xs text-muted-foreground">
            Demo controls
          </DropdownMenuLabel>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <UserRoundCog /> Switch persona
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
              {personas.data?.map((p) => (
                <DropdownMenuItem
                  key={p.id}
                  disabled={p.id === me.id}
                  onSelect={() => void switchTo(p)}
                >
                  <UserAvatar user={p} size="xs" />
                  <span className="flex-1 truncate">{p.displayName}</span>
                  {p.id === me.id ? (
                    <Check className="text-muted-foreground" />
                  ) : (
                    p.role === 'ADMIN' && (
                      <span className="text-xs text-muted-foreground">Admin</span>
                    )
                  )}
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <ExternalLink /> Open as another user
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent className="max-h-80 w-56 overflow-y-auto">
              <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">
                Opens a new tab signed in as them
              </DropdownMenuLabel>
              {others.map((p) => (
                <DropdownMenuItem key={p.id} onSelect={() => openInNewTab(p)}>
                  <UserAvatar user={p} size="xs" />
                  <span className="truncate">{p.displayName}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuSubContent>
          </DropdownMenuSub>

          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={fastForward.isPending}
            onSelect={() => fastForward.mutate({ target: 'next-end' })}
          >
            <FastForward /> Skip to the next auction ending
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={fastForward.isPending}
            onSelect={() => fastForward.mutate({ minutes: 60 })}
          >
            <Clock /> Jump ahead 1 hour
          </DropdownMenuItem>
          <DropdownMenuCheckboxItem
            checked={info.data?.botsEnabled ?? true}
            disabled={!info.data || setBots.isPending}
            onCheckedChange={(checked) => setBots.mutate(checked)}
          >
            Simulated bidders
          </DropdownMenuCheckboxItem>

          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setConfirmReset(true)}>
            <RotateCcw /> Reset sandbox…
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={welcome.open}>
            <Info /> About this project
          </DropdownMenuItem>
          {info.data && (
            <p className="px-2 pt-1 pb-1.5 text-xs text-muted-foreground">
              If left idle, it's deleted {formatRelative(Date.parse(info.data.expiresAt), now)}
            </p>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Start over with a fresh sandbox?</AlertDialogTitle>
            <AlertDialogDescription>
              Everything here (bids, chat, changes you made) is deleted and replaced with a newly
              seeded {info.data?.kind === 'BLANK' ? 'blank' : 'demo'} sandbox. Other tabs you have
              open move over too.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={() => reset.mutate()} disabled={reset.isPending}>
              Reset sandbox
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}
