import { ExternalLink, FlaskConical } from 'lucide-react'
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

const changes = [
  'Every visitor gets a private sandbox, seeded with teams, lots and a bidding history.',
  'Bidding is open: bid any amount from the minimum up to what you have. The original made every bid your whole balance.',
  'Each lot belongs to one team, and only that team can bid on it.',
  'Bids, chat and announcements arrive live, and a few simulated bidders keep the room busy.',
]

/** First-visit story of the project. Mounted once per sandbox layout. */
export function WelcomeDialog() {
  const open = useWelcomeOpen()
  useEffect(() => welcome.showIfNew(), [])

  return (
    <Dialog open={open} onOpenChange={(next) => !next && welcome.close()}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <p className="text-xs font-semibold tracking-[0.14em] text-muted-foreground uppercase">
            About this project
          </p>
          <DialogTitle className="font-display text-2xl font-bold">
            Welcome to Kognitive Auction
          </DialogTitle>
          <DialogDescription className="text-base leading-relaxed text-foreground/80">
            Kognitive Auction started as a team project in my 2025–26 university course: a real-time
            auction where teams bid KogBucks on prizes.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 text-sm leading-relaxed text-foreground/80">
          <p>
            The original code was lost, so I rebuilt it from scratch in 2026 with AI assistance.
            Same idea, a few things changed:
          </p>
          <ul className="list-disc space-y-1.5 pl-5 marker:text-muted-foreground">
            {changes.map((text) => (
              <li key={text}>{text}</li>
            ))}
          </ul>
          <div className="border-t pt-4">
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
