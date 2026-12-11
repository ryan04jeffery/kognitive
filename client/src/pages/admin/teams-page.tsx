import { TEAM_COLORS, type AdminTeam, type TeamInput } from '@auction-house/shared'
import { Check, Loader2, Pencil, Plus, Trash2, UsersRound } from 'lucide-react'
import { useState } from 'react'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { swatches } from '@/components/app/palette'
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
import { Button, buttonVariants } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import { FormField } from '@/features/admin/form-field'
import { useAdminMutation, useTeams } from '@/features/admin/queries'
import { ApiError, firstLine } from '@/lib/api'
import { cn } from '@/lib/utils'
import { AdminPageHeader } from './admin-layout'

export function TeamsPage() {
  const { data, isPending, error, refetch } = useTeams()
  const [editing, setEditing] = useState<{ team: AdminTeam | null } | null>(null)
  const [deleting, setDeleting] = useState<AdminTeam | null>(null)
  const remove = useAdminMutation<string>((id) => ({ method: 'DELETE', path: `/teams/${id}` }), {
    success: 'Team deleted',
  })

  return (
    <>
      <AdminPageHeader
        title="Teams"
        description="Teams get their own chat room and appear on the leaderboard. Assign people from Users."
        actions={
          <Button onClick={() => setEditing({ team: null })}>
            <Plus /> New team
          </Button>
        }
      />
      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Skeleton className="h-40 rounded-lg" />
          <Skeleton className="h-40 rounded-lg" />
        </div>
      ) : data.length === 0 ? (
        <EmptyState icon={UsersRound} title="No teams yet">
          Create one to give people a team chat.
        </EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {data.map((team) => (
            <Card key={team.id} className="gap-3">
              <CardHeader className="flex flex-row items-center gap-3">
                <span
                  aria-hidden
                  className={cn('size-3 rounded-full', swatches[team.color]?.solid)}
                />
                <CardTitle className="flex-1 text-base">{team.name}</CardTitle>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Edit ${team.name}`}
                  onClick={() => setEditing({ team })}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label={`Delete ${team.name}`}
                  onClick={() => setDeleting(team)}
                >
                  <Trash2 />
                </Button>
              </CardHeader>
              <CardContent>
                {team.members.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No members yet.</p>
                ) : (
                  <ul className="flex flex-wrap gap-2">
                    {team.members.map((m) => (
                      <li
                        key={m.id}
                        className="flex items-center gap-1.5 rounded-full border py-0.5 pr-2.5 pl-0.5 text-sm"
                      >
                        <UserAvatar user={m} className="size-6" />
                        {m.displayName}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {editing && <TeamDialog team={editing.team} onClose={() => setEditing(null)} />}

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting?.members.length
                ? `Its ${deleting.members.length} members will be left without a team, and the team chat history is deleted.`
                : 'The team chat history is deleted too.'}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              className={buttonVariants({ variant: 'destructive' })}
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              Delete team
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

function TeamDialog({ team, onClose }: { team: AdminTeam | null; onClose: () => void }) {
  const [name, setName] = useState(team?.name ?? '')
  const [color, setColor] = useState<TeamInput['color']>(
    (team?.color as TeamInput['color']) ?? 'indigo',
  )
  const [error, setError] = useState<string | null>(null)
  const save = useAdminMutation<TeamInput>(
    (body) =>
      team
        ? { method: 'PATCH', path: `/teams/${team.id}`, body }
        : { method: 'POST', path: '/teams', body },
    { success: team ? 'Team updated' : 'Team created', inlineErrors: true },
  )

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            save.mutate(
              { name: name.trim(), color },
              {
                onSuccess: onClose,
                onError: (err) =>
                  setError(err instanceof ApiError ? firstLine(err.message) : 'Could not save'),
              },
            )
          }}
        >
          <DialogHeader>
            <DialogTitle>{team ? 'Edit team' : 'New team'}</DialogTitle>
            <DialogDescription>Names must be unique within the sandbox.</DialogDescription>
          </DialogHeader>
          <FormField id="t-name" label="Name">
            <Input
              id="t-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              minLength={2}
              maxLength={60}
              autoFocus
            />
          </FormField>
          <fieldset>
            <legend className="mb-2 text-sm font-medium">Colour</legend>
            <div className="flex flex-wrap gap-2" role="radiogroup">
              {TEAM_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  onClick={() => setColor(c)}
                  className={cn(
                    'flex size-8 items-center justify-center rounded-full ring-offset-2 ring-offset-background transition focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                    swatches[c]?.solid,
                    color === c && 'ring-2 ring-foreground',
                  )}
                >
                  {color === c && <Check className="size-4" />}
                </button>
              ))}
            </div>
          </fieldset>
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={save.isPending}>
              {save.isPending && <Loader2 className="animate-spin" />}{' '}
              {team ? 'Save' : 'Create team'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
