import { ANNOUNCEMENT_BODY_MAX, ANNOUNCEMENT_TITLE_MAX } from '@auction-house/shared'
import { Loader2, Megaphone } from 'lucide-react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError } from '@/lib/api'
import { useCreateAnnouncement } from './queries'

/** Admin-only form to broadcast an announcement to everyone in the sandbox. */
export function AnnouncementDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const create = useCreateAnnouncement()
  const valid = title.trim().length > 0 && body.trim().length > 0

  const submit = () => {
    create.mutate(
      { title: title.trim(), body: body.trim() },
      {
        onSuccess: () => {
          toast.success('Announcement sent to everyone')
          setTitle('')
          setBody('')
          onOpenChange(false)
        },
        onError: (error) =>
          toast.error('Announcement not sent', {
            description: error instanceof ApiError ? error.message : undefined,
          }),
      },
    )
  }

  return (
    <Dialog open={open} onOpenChange={(next) => !create.isPending && onOpenChange(next)}>
      <DialogContent>
        <form
          onSubmit={(event) => {
            event.preventDefault()
            if (valid) submit()
          }}
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Megaphone className="size-5 text-primary" /> New announcement
            </DialogTitle>
            <DialogDescription>
              Everyone connected sees it instantly. It also stays in the announcements list.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-4">
            <div className="space-y-2">
              <Label htmlFor="announcement-title">Title</Label>
              <Input
                id="announcement-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={ANNOUNCEMENT_TITLE_MAX}
                placeholder="e.g. New items drop at 6pm"
                autoFocus
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="announcement-body">Message</Label>
              <Textarea
                id="announcement-body"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                maxLength={ANNOUNCEMENT_BODY_MAX}
                rows={4}
                placeholder="What should everyone know?"
              />
              <p className="tabular text-right text-xs text-muted-foreground">
                {body.length}/{ANNOUNCEMENT_BODY_MAX}
              </p>
            </div>
          </div>
          <DialogFooter className="mt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={create.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!valid || create.isPending}>
              {create.isPending && <Loader2 className="animate-spin" />}
              Send to everyone
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
