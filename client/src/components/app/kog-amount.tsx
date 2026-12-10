import { Coins } from 'lucide-react'
import { formatAmount } from '@/lib/format'
import { cn } from '@/lib/utils'

/** A KogBucks amount with the coin mark. Screen readers hear "1,200 KogBucks". */
export function KogAmount({
  value,
  className,
  iconClassName,
}: {
  value: number
  className?: string
  iconClassName?: string
}) {
  return (
    <span className={cn('tabular inline-flex items-center gap-1 font-semibold', className)}>
      <Coins aria-hidden className={cn('size-[0.9em] text-amber-500', iconClassName)} />
      {formatAmount(value)}
      <span className="sr-only"> KogBucks</span>
    </span>
  )
}
