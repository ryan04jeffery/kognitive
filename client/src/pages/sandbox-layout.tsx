import { useEffect, useRef, useState } from 'react'
import { Outlet, useParams, useSearchParams } from 'react-router'
import { AppHeader } from '@/components/app/app-header'
import { TooltipProvider } from '@/components/ui/tooltip'
import { ChatPanel } from '@/features/chat/chat-panel'
import { ChatUiContext, createChatUiStore, type ChatUiStore } from '@/features/chat/chat-ui-store'
import { WelcomeDialog } from '@/features/demo/welcome-dialog'
import { useRealtime } from '@/features/realtime/use-realtime'
import { useSession } from '@/features/session/session'
import { SessionProvider } from '@/features/session/session-context'
import { PersonaPickerPage } from './persona-picker-page'

export function SandboxLayout() {
  const { sandboxId = '' } = useParams()
  return (
    // Keyed so moving to a different sandbox resets all session state.
    // Tooltips live here rather than at the root so the landing page doesn't load them.
    <TooltipProvider delayDuration={200}>
      <SessionProvider key={sandboxId} sandboxId={sandboxId}>
        <SignedInGate />
        <WelcomeDialog />
      </SessionProvider>
    </TooltipProvider>
  )
}

function SignedInGate() {
  const { token, me, signIn } = useSession()
  const [params, setParams] = useSearchParams()
  const autoSignIn = useRef(false)

  // `?as=<userId>` opens this tab as a specific persona (used by "open as another user").
  const asUser = params.get('as')
  useEffect(() => {
    if (!asUser || autoSignIn.current) return
    autoSignIn.current = true
    void signIn(asUser).finally(() =>
      setParams(
        (prev) => {
          const next = new URLSearchParams(prev)
          next.delete('as')
          return next
        },
        { replace: true },
      ),
    )
  }, [asUser, signIn, setParams])

  if (!token) return asUser ? null : <PersonaPickerPage />
  if (!me) {
    return (
      <div className="flex min-h-screen items-center justify-center" aria-busy="true">
        <div className="size-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <span className="sr-only">Loading…</span>
      </div>
    )
  }
  return <SignedInShell />
}

function SignedInShell() {
  const [chatUi] = useState(createChatUiStore)
  return (
    <ChatUiContext.Provider value={chatUi}>
      <Shell chatUi={chatUi} />
    </ChatUiContext.Provider>
  )
}

function Shell({ chatUi }: { chatUi: ChatUiStore }) {
  const connection = useRealtime(chatUi)
  return (
    <div className="min-h-screen">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm font-medium shadow focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <AppHeader connection={connection} />
      <main id="main-content" tabIndex={-1} className="outline-none">
        <Outlet />
      </main>
      <ChatPanel />
    </div>
  )
}
