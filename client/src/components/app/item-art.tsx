import {
  Armchair,
  Cpu,
  Gamepad2,
  GraduationCap,
  Headphones,
  Package,
  Ticket,
  type LucideIcon,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { swatch } from './palette'

const categoryArt: Record<string, { icon: LucideIcon; color: string }> = {
  Audio: { icon: Headphones, color: 'violet' },
  Tech: { icon: Cpu, color: 'sky' },
  Home: { icon: Armchair, color: 'amber' },
  Gaming: { icon: Gamepad2, color: 'fuchsia' },
  Experiences: { icon: Ticket, color: 'rose' },
  Campus: { icon: GraduationCap, color: 'emerald' },
}

/**
 * Item image, or generated category artwork when there is no photo: a soft gradient with a large
 * category icon. Consistent and lightweight, with no third-party image hosting.
 */
export function ItemArt({
  imageUrl,
  category,
  title,
  className,
  iconClassName,
}: {
  imageUrl: string | null
  category: string
  title: string
  className?: string
  iconClassName?: string
}) {
  if (imageUrl) {
    return (
      <img src={imageUrl} alt={title} className={cn('object-cover', className)} loading="lazy" />
    )
  }
  const art = categoryArt[category] ?? { icon: Package, color: 'indigo' }
  const Icon = art.icon
  return (
    <div
      role="img"
      aria-label={`${category} item: ${title}`}
      className={cn(
        'relative flex items-center justify-center overflow-hidden bg-gradient-to-br',
        swatch(art.color).gradient,
        className,
      )}
    >
      <div className="absolute -top-10 -right-10 size-40 rounded-full bg-white/40 blur-2xl" />
      <div className="absolute -bottom-12 -left-8 size-36 rounded-full bg-white/50 blur-2xl" />
      <Icon className={cn('relative size-16 opacity-80', iconClassName)} strokeWidth={1.25} />
    </div>
  )
}
