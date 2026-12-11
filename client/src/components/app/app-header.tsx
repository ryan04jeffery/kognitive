import { ChevronDown, LayoutDashboard, LogOut, MessagesSquare, Trophy, Users } from 'lucide-react'
import { Link, NavLink, useNavigate } from 'react-router'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { AnnouncementsMenu } from '@/features/announcements/announcements-menu'
import { DemoMenu } from '@/features/demo/demo-menu'
import { useChatUi, useChatUiStore } from '@/features/chat/chat-ui-store'
import type { ConnectionState } from '@/features/realtime/use-realtime'
import { useSignedInSession } from '@/features/session/session'
import { cn } from '@/lib/utils'
import { CreditAmount } from './credit-amount'
import { Logo } from './logo'
import { ThemeSubmenu } from './theme-menu'
import { UserAvatar } from './user-avatar'

const connectionCopy: Record<ConnectionState, { label: string; dot: string }> = {
  live: { label: 'Live updates on', dot: 'bg-success' },
  connecting: { label: 'Connecting…', dot: 'bg-warning animate-pulse' },
  offline: { label: 'Reconnecting… updates paused', dot: 'bg-destructive animate-pulse' },
}

export function AppHeader({ connection }: { connection: ConnectionState }) {
  const { me, path, signOut } = useSignedInSession()
  const navigate = useNavigate()
  const status = connectionCopy[connection]
  const chatUi = useChatUiStore()
  const unreadChat = useChatUi((s) => s.unread.global + s.unread.team)

  const signOutToPicker = () => {
    signOut()
    navigate(path())
  }

  return (
    <header className="sticky top-0 z-40 border-b bg-background/80 backdrop-blur supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:px-6 lg:gap-4">
        <Link
          to={path()}
          className="rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Logo compact />
        </Link>

        <nav aria-label="Main" className="hidden items-center gap-1 sm:flex">
          {[
            { to: path(), label: 'Auctions', end: true },
            me.role === 'ADMIN'
              ? { to: path('/admin'), label: 'Dashboard', end: false }
              : { to: path('/wins'), label: 'My wins', end: false },
          ].map((link) => (
            <NavLink
              key={link.label}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  'rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap transition-colors hover:text-foreground aria-[current=page]:underline aria-[current=page]:decoration-mark aria-[current=page]:decoration-[3px] aria-[current=page]:underline-offset-[10px]',
                  isActive ? 'text-foreground' : 'text-muted-foreground',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>

        <div className="ml-auto flex items-center gap-0.5 sm:gap-1 lg:gap-2">
          <Tooltip>
            <TooltipTrigger asChild>
              <span
                className="inline-flex items-center gap-2 rounded-full px-2 py-1 text-xs text-muted-foreground"
                tabIndex={0}
              >
                <span className={cn('size-2 rounded-full', status.dot)} aria-hidden />
                <span className="hidden md:inline">
                  {connection === 'live' ? 'Live' : status.label}
                </span>
                <span className="sr-only md:hidden">{status.label}</span>
              </span>
            </TooltipTrigger>
            <TooltipContent>{status.label}</TooltipContent>
          </Tooltip>

          {me.role === 'USER' && (
            <Tooltip>
              <TooltipTrigger asChild>
                <div
                  tabIndex={0}
                  className="hidden items-center gap-3 rounded-full border bg-card px-3 py-1.5 text-sm sm:flex"
                >
                  <span className="flex items-center gap-1.5">
                    <span className="text-muted-foreground">Available</span>
                    <CreditAmount value={me.availableBalance} />
                  </span>
                  {me.heldBalance > 0 && (
                    <span className="flex items-center gap-1.5 border-l pl-3">
                      <span className="text-muted-foreground">Held</span>
                      <CreditAmount value={me.heldBalance} className="text-muted-foreground" />
                    </span>
                  )}
                </div>
              </TooltipTrigger>
              <TooltipContent className="max-w-64">
                Available credits are what your next bid will be. Held credits back your leading
                bids and come back if you’re outbid.
              </TooltipContent>
            </Tooltip>
          )}

          <DemoMenu />
          <AnnouncementsMenu />
          <Button
            variant="ghost"
            size="icon"
            className="relative rounded-full"
            onClick={() => chatUi.open()}
            aria-label={`Open chat${unreadChat ? `, ${unreadChat} unread` : ''}`}
          >
            <MessagesSquare />
            {unreadChat > 0 && (
              <span className="tabular absolute -top-0.5 -right-0.5 min-w-4 rounded-full bg-primary px-1 text-[10px] leading-4 font-semibold text-primary-foreground ring-2 ring-background">
                {unreadChat > 9 ? '9+' : unreadChat}
              </span>
            )}
          </Button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" className="h-10 gap-2 rounded-full px-1 sm:pr-2">
                <UserAvatar user={me} />
                <span className="hidden max-w-32 truncate text-sm font-medium lg:inline">
                  {me.displayName}
                </span>
                <ChevronDown className="hidden size-4 text-muted-foreground sm:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="font-medium">{me.displayName}</p>
                <p className="text-xs text-muted-foreground">
                  {me.role === 'ADMIN' ? 'Administrator' : (me.team?.name ?? 'No team')}
                </p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="sm:hidden"
                onSelect={() => navigate(path(me.role === 'ADMIN' ? '/admin' : '/wins'))}
              >
                {me.role === 'ADMIN' ? <LayoutDashboard /> : <Trophy />}
                {me.role === 'ADMIN' ? 'Dashboard' : 'My wins'}
              </DropdownMenuItem>
              <ThemeSubmenu />
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={signOutToPicker}>
                <Users /> Choose someone else
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={signOutToPicker}>
                <LogOut /> Sign out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      {me.role === 'USER' && (
        <MobileBalanceStrip available={me.availableBalance} held={me.heldBalance} />
      )}
    </header>
  )
}

/**
 * Phones have no room for the balance pill, and tooltips don't work on touch, so the balance gets
 * its own slim row with both numbers spelled out.
 */
function MobileBalanceStrip({ available, held }: { available: number; held: number }) {
  return (
    <div className="flex items-center justify-between gap-3 border-t px-3 py-1.5 text-xs sm:hidden">
      <span className="flex items-center gap-1.5">
        <span className="text-muted-foreground">Available</span>
        <CreditAmount value={available} className="text-sm" />
      </span>
      <span className="flex items-center gap-1.5">
        <span className="text-muted-foreground">Held in leading bids</span>
        <CreditAmount value={held} className="text-sm text-muted-foreground" />
      </span>
    </div>
  )
}
