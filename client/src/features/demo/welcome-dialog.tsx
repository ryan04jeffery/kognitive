import {
  Bot,
  Coins,
  ExternalLink,
  FlaskConical,
  LayoutDashboard,
  MessagesSquare,
  ShieldCheck,
} from 'lucide-react'
import { useEffect } from 'react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { REPO_URL } from '@/lib/links'
import { useWelcomeOpen, welcome } from './welcome-store'

const improvements = [
  { icon: ShieldCheck, text: 'A private sandbox for every visitor, seeded with realistic data' },
  {
    icon: Coins,
    text: 'All-or-nothing bidding that stays correct when bids land at the same moment',
  },
  { icon: MessagesSquare, text: 'Live bids, team chat and announcements over WebSockets' },
  { icon: Bot, text: 'Simulated bidders, so there is always something happening' },
  { icon: LayoutDashboard, text: 'An admin dashboard with live analytics' },
]

/** First-visit story of the project. Mounted once per sandbox layout. */
export function WelcomeDialog() {
  const open = useWelcomeOpen()
  useEffect(() => welcome.showIfNew(), [])

  return (
    <Dialog open={open} onOpenChange={(next) => !next && welcome.close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-wide text-primary uppercase">
            About this project
          </p>
          <DialogTitle className="text-2xl">Welcome to Kognitive Auction</DialogTitle>
          <DialogDescription className="text-base leading-relaxed text-foreground/80">
            Kognitive Auction started as a team project in my 2025–26 university course: a real-time
            auction where teams bid KogBucks on prizes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
          <p>
            When I went to add it to my resume, the original code was gone. Rather than dwell on it,
            I rebuilt it from scratch in 2026 with the skills I've gained since, working with AI
            assistance, in a fraction of the original time. It isn't an exact copy, but it's the
            same idea, and better in a few ways:
          </p>
          <ul className="space-y-2">
            {improvements.map(({ icon: Icon, text }) => (
              <li key={text} className="flex gap-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                  <Icon className="size-4" />
                </span>
                <span className="pt-1">{text}</span>
              </li>
            ))}
          </ul>
          <div className="rounded-lg border bg-muted/40 p-4">
            <p className="font-medium text-foreground">How to explore</p>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Try the admin (Morgan Reyes), then a bidder.</li>
              <li>
                Open a second tab as someone else from the{' '}
                <span className="inline-flex items-center gap-1 font-medium text-foreground">
                  <FlaskConical className="size-3.5" /> Demo
                </span>{' '}
                menu and watch them bid against each other.
              </li>
              <li>The same menu fast-forwards time, pauses the bots and resets everything.</li>
            </ul>
            <p className="mt-3 text-muted-foreground">
              This sandbox is yours alone. It's deleted after 24 hours without a visit.
            </p>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:justify-between">
          <Button variant="ghost" asChild>
            <a href={REPO_URL} target="_blank" rel="noreferrer">
              View the code <ExternalLink />
            </a>
          </Button>
          <Button onClick={welcome.close} autoFocus>
            Start exploring
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
