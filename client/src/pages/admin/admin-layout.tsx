import {
  Gavel,
  LayoutDashboard,
  Megaphone,
  MessageSquareQuote,
  PackageX,
  ShieldAlert,
  Users,
  UsersRound,
} from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router'
import { EmptyState } from '@/components/app/page-states'
import { Button } from '@/components/ui/button'
import { AnnouncementDialog } from '@/features/announcements/announcement-dialog'
import { useSignedInSession } from '@/features/session/session'
import { cn } from '@/lib/utils'

const sections = [
  { to: '', label: 'Overview', icon: LayoutDashboard, end: true },
  { to: 'auctions', label: 'Auctions', icon: Gavel },
  { to: 'unsold', label: 'Unsold items', icon: PackageX },
  { to: 'users', label: 'Users', icon: Users },
  { to: 'teams', label: 'Teams', icon: UsersRound },
  { to: 'reviews', label: 'Reviews', icon: MessageSquareQuote },
] as const

export function AdminLayout() {
  const { me, path } = useSignedInSession()
  const [announcing, setAnnouncing] = useState(false)

  if (me.role !== 'ADMIN') {
    return (
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <EmptyState icon={ShieldAlert} title="Admins only">
          The dashboard is for the sandbox admin.{' '}
          <Link to={path()} className="font-medium text-primary underline-offset-4 hover:underline">
            Back to auctions
          </Link>
        </EmptyState>
      </main>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:grid lg:grid-cols-[13rem_1fr] lg:gap-8 lg:py-8">
      <aside className="mb-6 lg:mb-0">
        <nav
          aria-label="Admin"
          className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 lg:sticky lg:top-24 lg:mx-0 lg:flex-col lg:px-0"
        >
          {sections.map(({ to, label, icon: Icon, ...rest }) => (
            <NavLink
              key={label}
              to={path(`/admin${to ? `/${to}` : ''}`)}
              end={'end' in rest}
              className={({ isActive }) =>
                cn(
                  'flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm font-medium transition',
                  isActive
                    ? 'bg-primary/10 text-primary'
                    : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                )
              }
            >
              <Icon className="size-4" />
              {label}
            </NavLink>
          ))}
          <Button
            variant="outline"
            size="sm"
            className="shrink-0 justify-start gap-2.5 lg:mt-4"
            onClick={() => setAnnouncing(true)}
          >
            <Megaphone /> Send announcement
          </Button>
        </nav>
      </aside>
      <main className="min-w-0">
        <Outlet />
      </main>
      <AnnouncementDialog open={announcing} onOpenChange={setAnnouncing} />
    </div>
  )
}

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string
  description?: string
  actions?: React.ReactNode
}) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {description && <p className="mt-1 text-sm text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex gap-2">{actions}</div>}
    </div>
  )
}
