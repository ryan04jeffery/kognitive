import { CHAT_MESSAGE_MAX, type ChatChannel } from '@auction-house/shared'
import { ArrowDown, Loader2, MessagesSquare, SendHorizontal, Users } from 'lucide-react'
import { useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { toast } from 'sonner'
import { swatch } from '@/components/app/palette'
import { UserAvatar } from '@/components/app/user-avatar'
import { Button } from '@/components/ui/button'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { SegmentedControl } from '@/components/app/segmented-control'
import { useSignedInSession } from '@/features/session/session'
import { ApiError } from '@/lib/api'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useChatUi, useChatUiStore } from './chat-ui-store'
import { groupMessages, useChatHistory, useSendMessage } from './queries'

/** Slide-over chat with Global and Team channels. History persists; new messages arrive live. */
export function ChatPanel() {
  const store = useChatUiStore()
  const open = useChatUi((s) => s.open)
  const channel = useChatUi((s) => s.channel)
  const unread = useChatUi((s) => s.unread)
  const { me } = useSignedInSession()

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? store.open() : store.close())}>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetHeader className="border-b px-5 py-4">
          <SheetTitle className="flex items-center gap-2">
            <MessagesSquare className="size-5 text-primary" /> Chat
          </SheetTitle>
          <SheetDescription className="sr-only">
            Talk to everyone in this sandbox, or just your team.
          </SheetDescription>
          <SegmentedControl<ChatChannel>
            label="Chat channel"
            className="mt-2 w-full"
            value={channel}
            onChange={(v) => store.open(v)}
            options={[
              {
                value: 'global',
                label: (
                  <>
                    Everyone <UnreadDot count={channel === 'global' ? 0 : unread.global} />
                  </>
                ),
              },
              {
                value: 'team',
                disabled: !me.team,
                label: (
                  <>
                    {me.team ? me.team.name : 'No team'}
                    <UnreadDot count={channel === 'team' ? 0 : unread.team} />
                  </>
                ),
              },
            ]}
          />
        </SheetHeader>
        {/* Keyed so each channel keeps its own scroll position logic. */}
        <ChannelView key={channel} channel={channel} />
      </SheetContent>
    </Sheet>
  )
}

function UnreadDot({ count }: { count: number }) {
  if (count === 0) return null
  return (
    <span className="tabular ml-1.5 rounded-full bg-primary px-1.5 text-[10px] leading-4 font-semibold text-primary-foreground">
      {count > 99 ? '99+' : count}
      <span className="sr-only"> unread</span>
    </span>
  )
}

const NEAR_BOTTOM_PX = 80

function ChannelView({ channel }: { channel: ChatChannel }) {
  const { me } = useSignedInSession()
  const history = useChatHistory(channel)
  const scroller = useRef<HTMLDivElement>(null)
  const stickToBottom = useRef(true)
  const restoreFrom = useRef<number | null>(null)
  const [showJump, setShowJump] = useState(false)
  const now = useServerNow()

  // Pages arrive newest-first; render oldest-first.
  const messages = useMemo(
    () => (history.data?.pages ?? []).toReversed().flatMap((page) => page.messages),
    [history.data],
  )
  const groups = useMemo(() => groupMessages(messages), [messages])

  // Keep the view pinned to the newest message, or anchored in place after loading older history.
  useLayoutEffect(() => {
    const el = scroller.current
    if (!el || messages.length === 0) return
    if (restoreFrom.current !== null) {
      el.scrollTop = el.scrollHeight - restoreFrom.current
      restoreFrom.current = null
    } else if (stickToBottom.current) {
      el.scrollTop = el.scrollHeight
    } else {
      setShowJump(true)
    }
  }, [messages.length])

  const onScroll = () => {
    const el = scroller.current
    if (!el) return
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX
    if (stickToBottom.current) setShowJump(false)
  }

  const loadOlder = () => {
    if (scroller.current)
      restoreFrom.current = scroller.current.scrollHeight - scroller.current.scrollTop
    void history.fetchNextPage()
  }

  const jumpToLatest = () => {
    stickToBottom.current = true
    setShowJump(false)
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' })
  }

  return (
    <>
      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          onScroll={onScroll}
          className="h-full overflow-y-auto px-5 py-4 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none focus-visible:ring-inset"
          // Focusable so keyboard users can scroll back through history.
          tabIndex={0}
          role="log"
          aria-live="polite"
          aria-label={channel === 'global' ? 'Messages to everyone' : 'Team messages'}
        >
          {history.isPending ? (
            <div className="space-y-4" aria-busy="true">
              {Array.from({ length: 6 }, (_, i) => (
                <div key={i} className="flex gap-3">
                  <div className="size-8 animate-pulse rounded-full bg-muted" />
                  <div className="flex-1 space-y-2">
                    <div className="h-3 w-24 animate-pulse rounded bg-muted" />
                    <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                  </div>
                </div>
              ))}
            </div>
          ) : history.isError ? (
            <p className="py-10 text-center text-sm text-muted-foreground">
              Couldn’t load messages.{' '}
              <button className="underline" onClick={() => history.refetch()}>
                Retry
              </button>
            </p>
          ) : (
            <>
              {history.hasNextPage && (
                <div className="mb-4 flex justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadOlder}
                    disabled={history.isFetchingNextPage}
                  >
                    {history.isFetchingNextPage && <Loader2 className="animate-spin" />}
                    Load earlier messages
                  </Button>
                </div>
              )}
              {groups.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center gap-2 py-16 text-center text-sm text-muted-foreground">
                  {channel === 'team' ? (
                    <Users className="size-6" />
                  ) : (
                    <MessagesSquare className="size-6" />
                  )}
                  No messages yet. Say hello!
                </div>
              ) : (
                <ol className="space-y-4">
                  {groups.map((group) => {
                    const mine = group.author.id === me.id
                    return (
                      <li key={group.key} className="flex gap-3">
                        <UserAvatar user={group.author} size="md" className="mt-0.5" />
                        <div className="min-w-0 flex-1">
                          <p className="flex flex-wrap items-center gap-x-2 text-sm">
                            <span className="font-semibold">
                              {mine ? 'You' : group.author.displayName}
                            </span>
                            {group.author.role === 'ADMIN' ? (
                              <span className="rounded-full bg-primary/10 px-1.5 text-[11px] font-medium text-primary">
                                Admin
                              </span>
                            ) : (
                              group.author.team &&
                              channel === 'global' && (
                                <span
                                  className={cn(
                                    'rounded-full px-1.5 text-[11px] ring-1 ring-inset',
                                    swatch(group.author.team.color).soft,
                                  )}
                                >
                                  {group.author.team.name}
                                </span>
                              )
                            )}
                            <time
                              className="text-xs text-muted-foreground"
                              dateTime={group.messages[0]!.createdAt}
                            >
                              {formatRelative(Date.parse(group.messages[0]!.createdAt), now)}
                            </time>
                          </p>
                          {group.messages.map((m) => (
                            <p
                              key={m.id}
                              className="mt-0.5 text-sm break-words whitespace-pre-wrap"
                            >
                              {m.body}
                            </p>
                          ))}
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </>
          )}
        </div>
        {showJump && (
          <Button
            size="sm"
            onClick={jumpToLatest}
            className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full shadow-md"
          >
            <ArrowDown /> New messages
          </Button>
        )}
      </div>
      <Composer channel={channel} onSent={() => (stickToBottom.current = true)} />
    </>
  )
}

function Composer({ channel, onSent }: { channel: ChatChannel; onSent: () => void }) {
  const [text, setText] = useState('')
  const send = useSendMessage(channel)
  const trimmed = text.trim()
  const remaining = CHAT_MESSAGE_MAX - text.length

  const submit = () => {
    if (!trimmed || send.isPending) return
    send.mutate(trimmed, {
      onSuccess: () => {
        setText('')
        onSent()
      },
      onError: (error) =>
        toast.error('Message not sent', {
          description: error instanceof ApiError ? error.message : 'Try again in a moment.',
        }),
    })
  }

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault()
      submit()
    }
  }

  return (
    <form
      className="border-t p-3"
      onSubmit={(event) => {
        event.preventDefault()
        submit()
      }}
    >
      <div className="flex items-end gap-2 rounded-lg border bg-background p-1.5 focus-within:ring-2 focus-within:ring-ring/50">
        <label htmlFor={`composer-${channel}`} className="sr-only">
          {channel === 'global' ? 'Message everyone' : 'Message your team'}
        </label>
        <textarea
          id={`composer-${channel}`}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
          maxLength={CHAT_MESSAGE_MAX}
          rows={1}
          placeholder={channel === 'global' ? 'Message everyone…' : 'Message your team…'}
          className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none [field-sizing:content] placeholder:text-muted-foreground"
        />
        <Button
          type="submit"
          size="icon"
          disabled={!trimmed || send.isPending}
          aria-label="Send message"
        >
          {send.isPending ? <Loader2 className="animate-spin" /> : <SendHorizontal />}
        </Button>
      </div>
      <p className="mt-1.5 flex justify-between px-1 text-[11px] text-muted-foreground">
        <span>Enter to send · Shift+Enter for a new line</span>
        {remaining <= 100 && (
          <span className={cn('tabular', remaining <= 20 && 'text-destructive')}>{remaining}</span>
        )}
      </p>
    </form>
  )
}
