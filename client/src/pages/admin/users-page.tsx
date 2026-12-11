import type { AdminUser, CreateUserInput, Role } from '@auction-house/shared'
import { Bot, Coins, Loader2, MoreHorizontal, Pencil, Plus, Users } from 'lucide-react'
import { useState } from 'react'
import { CreditAmount } from '@/components/app/credit-amount'
import { EmptyState, ErrorState } from '@/components/app/page-states'
import { swatches } from '@/components/app/palette'
import { UserAvatar } from '@/components/app/user-avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { FormField } from '@/features/admin/form-field'
import { useAdminMutation, useAdminUsers, useSetBalance, useTeams } from '@/features/admin/queries'
import { useSignedInSession } from '@/features/session/session'
import { ApiError, firstLine } from '@/lib/api'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'
import { AdminPageHeader } from './admin-layout'

type Dialogs =
  { kind: 'user'; user: AdminUser | null } | { kind: 'balance'; user: AdminUser } | null

export function UsersPage() {
  const { data, isPending, error, refetch } = useAdminUsers()
  const { me } = useSignedInSession()
  const [dialog, setDialog] = useState<Dialogs>(null)

  return (
    <>
      <AdminPageHeader
        title="Users"
        description="Everyone in this sandbox, their teams and their credits."
        actions={
          <Button onClick={() => setDialog({ kind: 'user', user: null })}>
            <Plus /> Add user
          </Button>
        }
      />
      {error ? (
        <ErrorState message={error.message} onRetry={() => void refetch()} />
      ) : isPending ? (
        <Skeleton className="h-96 rounded-lg" />
      ) : data.length === 0 ? (
        <EmptyState icon={Users} title="No users yet" />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>User</TableHead>
                <TableHead className="hidden md:table-cell">Team</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Held</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Bids</TableHead>
                <TableHead className="hidden text-right lg:table-cell">Wins</TableHead>
                <TableHead className="w-10">
                  <span className="sr-only">Actions</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <UserAvatar user={u} className="size-8" />
                      <div className="min-w-0">
                        <p className="flex items-center gap-1.5 font-medium">
                          <span className="truncate">{u.displayName}</span>
                          {u.id === me.id && (
                            <span className="text-xs text-muted-foreground">(you)</span>
                          )}
                          {u.role === 'ADMIN' && <Badge variant="secondary">Admin</Badge>}
                          {u.isBot && (
                            <Badge variant="outline" className="gap-1">
                              <Bot className="size-3" /> Bot
                            </Badge>
                          )}
                        </p>
                        <p className="truncate text-xs text-muted-foreground">{u.email}</p>
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">
                    {u.team ? (
                      <span className="inline-flex items-center gap-2 text-sm">
                        <span
                          aria-hidden
                          className={cn('size-2.5 rounded-full', swatches[u.team.color]?.solid)}
                        />
                        {u.team.name}
                      </span>
                    ) : (
                      <span className="text-sm text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell className="text-right">
                    <CreditAmount value={u.availableBalance} />
                  </TableCell>
                  <TableCell className="tabular hidden text-right text-muted-foreground sm:table-cell">
                    {formatAmount(u.heldBalance)}
                  </TableCell>
                  <TableCell className="tabular hidden text-right lg:table-cell">
                    {u.bidCount}
                  </TableCell>
                  <TableCell className="tabular hidden text-right lg:table-cell">
                    {u.winCount}
                  </TableCell>
                  <TableCell>
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Actions for ${u.displayName}`}
                        >
                          <MoreHorizontal />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem onSelect={() => setDialog({ kind: 'user', user: u })}>
                          <Pencil /> Edit details
                        </DropdownMenuItem>
                        <DropdownMenuItem onSelect={() => setDialog({ kind: 'balance', user: u })}>
                          <Coins /> Set balance
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}

      {dialog?.kind === 'user' && <UserDialog user={dialog.user} onClose={() => setDialog(null)} />}
      {dialog?.kind === 'balance' && (
        <BalanceDialog user={dialog.user} onClose={() => setDialog(null)} />
      )}
    </>
  )
}

const NO_TEAM = 'none'

function UserDialog({ user, onClose }: { user: AdminUser | null; onClose: () => void }) {
  const teams = useTeams()
  const [displayName, setDisplayName] = useState(user?.displayName ?? '')
  const [email, setEmail] = useState(user?.email ?? '')
  const [role, setRole] = useState<Role>(user?.role ?? 'USER')
  const [teamId, setTeamId] = useState(user?.team?.id ?? NO_TEAM)
  const [balance, setBalance] = useState('500')
  const [error, setError] = useState<string | null>(null)

  const save = useAdminMutation<Partial<CreateUserInput>>(
    (body) =>
      user
        ? { method: 'PATCH', path: `/users/${user.id}`, body }
        : { method: 'POST', path: '/users', body },
    { success: user ? 'User updated' : 'User added', inlineErrors: true },
  )

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    const body: Partial<CreateUserInput> = {
      displayName: displayName.trim(),
      email: email.trim(),
      role,
      teamId: teamId === NO_TEAM ? null : teamId,
    }
    if (!user) body.availableBalance = Number(balance)
    save.mutate(body, {
      onSuccess: onClose,
      onError: (err) =>
        setError(err instanceof ApiError ? firstLine(err.message) : 'Could not save'),
    })
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <form onSubmit={submit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>{user ? `Edit ${user.displayName}` : 'Add a user'}</DialogTitle>
            <DialogDescription>
              {user
                ? 'Team changes move their chat over immediately.'
                : 'They can sign in from the persona picker straight away.'}
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="u-name" label="Name">
              <Input
                id="u-name"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                minLength={2}
                maxLength={60}
              />
            </FormField>
            <FormField id="u-email" label="Email">
              <Input
                id="u-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                maxLength={191}
              />
            </FormField>
            <FormField id="u-role" label="Role">
              <Select value={role} onValueChange={(v) => setRole(v as Role)}>
                <SelectTrigger id="u-role" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="USER">Bidder</SelectItem>
                  <SelectItem value="ADMIN">Admin</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField id="u-team" label="Team">
              <Select value={teamId} onValueChange={setTeamId}>
                <SelectTrigger id="u-team" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_TEAM}>No team</SelectItem>
                  {teams.data?.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </FormField>
            {!user && (
              <FormField id="u-balance" label="Starting credits">
                <Input
                  id="u-balance"
                  type="number"
                  min={0}
                  max={1_000_000}
                  value={balance}
                  onChange={(e) => setBalance(e.target.value)}
                  required
                />
              </FormField>
            )}
          </div>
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
              {save.isPending && <Loader2 className="animate-spin" />} {user ? 'Save' : 'Add user'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function BalanceDialog({ user, onClose }: { user: AdminUser; onClose: () => void }) {
  const [value, setValue] = useState(String(user.availableBalance))
  const setBalance = useSetBalance()
  const target = Number(value)
  const delta = Number.isFinite(target) ? target - user.availableBalance : 0

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="grid gap-4"
          onSubmit={(e) => {
            e.preventDefault()
            setBalance.mutate({ userId: user.id, availableBalance: target }, { onSuccess: onClose })
          }}
        >
          <DialogHeader>
            <DialogTitle>Set {user.displayName}'s balance</DialogTitle>
            <DialogDescription>
              Changes their available credits. Held credits ({formatAmount(user.heldBalance)}) back
              leading bids and can't be changed here. The change is recorded in the ledger.
            </DialogDescription>
          </DialogHeader>
          <FormField
            id="b-value"
            label="Available credits"
            hint={
              delta === 0
                ? 'No change'
                : `${delta > 0 ? '+' : '−'}${formatAmount(Math.abs(delta))} from now`
            }
          >
            <Input
              id="b-value"
              type="number"
              min={0}
              max={1_000_000}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              required
              autoFocus
            />
          </FormField>
          <DialogFooter>
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" disabled={setBalance.isPending || delta === 0}>
              {setBalance.isPending && <Loader2 className="animate-spin" />} Update balance
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
