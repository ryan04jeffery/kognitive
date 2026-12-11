import type { TeamRef } from '@auction-house/shared'
import { cn } from '@/lib/utils'
import { swatch } from './palette'

/** The team an auction is for: a coloured dot and the team's name. */
export function TeamTag({
  team,
  mine,
  className,
}: {
  team: TeamRef
  mine?: boolean
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex max-w-full items-center gap-1.5 text-xs font-medium text-muted-foreground',
        className,
      )}
    >
      <span className={cn('size-2 shrink-0 rounded-full', swatch(team.color).solid)} aria-hidden />
      <span className="truncate">
        <span className="sr-only">For </span>
        {team.name}
        {mine && <span className="text-foreground"> · your team</span>}
      </span>
    </span>
  )
}
