import type { UserRef } from '@auction-house/shared'
import { initials } from '@/lib/format'
import { cn } from '@/lib/utils'
import { swatch } from './palette'

const sizes = {
  xs: 'size-5 text-[10px]',
  sm: 'size-7 text-xs',
  md: 'size-9 text-sm',
  lg: 'size-12 text-base',
}

export function UserAvatar({
  user,
  size = 'sm',
  className,
}: {
  user: Pick<UserRef, 'displayName' | 'avatarColor'>
  size?: keyof typeof sizes
  className?: string
}) {
  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold select-none',
        swatch(user.avatarColor).solid,
        sizes[size],
        className,
      )}
    >
      {initials(user.displayName)}
    </span>
  )
}
