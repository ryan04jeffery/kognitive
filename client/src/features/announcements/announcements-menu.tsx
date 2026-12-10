import { Bell, Megaphone, Plus } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useChatUi, useChatUiStore } from '@/features/chat/chat-ui-store'
import { useSignedInSession } from '@/features/session/session'
import { useServerNow } from '@/lib/clock'
import { formatRelative } from '@/lib/format'
import { AnnouncementDialog } from './announcement-dialog'
import { useAnnouncements } from './queries'

export function AnnouncementsMenu() {
  const { me } = useSignedInSession()
  const announcements = useAnnouncements()
  const unread = useChatUi((s) => s.unreadAnnouncements)
  const store = useChatUiStore()
  const [composing, setComposing] = useState(false)
  const now = useServerNow()

  return (
    <>
      <DropdownMenu onOpenChange={(open) => open && store.announcementsSeen()}>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="relative rounded-full"
            aria-label={`Announcements${unread ? `, ${unread} new` : ''}`}
          >
            <Bell />
            {unread > 0 && (
              <span className="absolute top-1.5 right-1.5 size-2 rounded-full bg-live ring-2 ring-background" />
            )}
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-80">
          <DropdownMenuLabel className="flex items-center gap-2">
            <Megaphone className="size-4 text-primary" /> Announcements
          </DropdownMenuLabel>
          {me.role === 'ADMIN' && (
            <DropdownMenuItem onSelect={() => setComposing(true)}>
              <Plus /> New announcement
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <div className="max-h-96 overflow-y-auto">
            {announcements.isPending ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">Loading…</p>
            ) : !announcements.data?.length ? (
              <p className="px-2 py-4 text-sm text-muted-foreground">No announcements yet.</p>
            ) : (
              announcements.data.map((a) => (
                <div key={a.id} className="rounded-md px-2 py-2.5">
                  <p className="text-sm font-medium">{a.title}</p>
                  <p className="mt-0.5 text-sm whitespace-pre-wrap text-muted-foreground">
                    {a.body}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {a.author.displayName} · {formatRelative(Date.parse(a.createdAt), now)}
                  </p>
                </div>
              ))
            )}
          </div>
        </DropdownMenuContent>
      </DropdownMenu>
      {me.role === 'ADMIN' && <AnnouncementDialog open={composing} onOpenChange={setComposing} />}
    </>
  )
}
