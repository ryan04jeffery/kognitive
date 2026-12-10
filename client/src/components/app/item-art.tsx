import {
  Armchair,
  BookOpen,
  Camera,
  Car,
  ChefHat,
  Coffee,
  Cpu,
  Dices,
  Disc3,
  Gamepad2,
  Gift,
  GraduationCap,
  Headphones,
  Keyboard,
  Monitor,
  Music,
  Package,
  Plane,
  Shirt,
  Speaker,
  Tablet,
  Ticket,
  Watch,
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

/** More specific artwork for common items, matched on the title; the category icon is the fallback. */
const keywordIcons: [RegExp, LucideIcon][] = [
  [/headphone/i, Headphones],
  [/speaker/i, Speaker],
  [/turntable|vinyl/i, Disc3],
  [/keyboard/i, Keyboard],
  [/monitor/i, Monitor],
  [/tablet/i, Tablet],
  [/e-?reader|book(?!store)/i, BookOpen],
  [/watch/i, Watch],
  [/camera/i, Camera],
  [/drone/i, Plane],
  [/espresso|coffee/i, Coffee],
  [/air fryer|cooking/i, ChefHat],
  [/chair|desk/i, Armchair],
  [/concert/i, Music],
  [/parking/i, Car],
  [/board game/i, Dices],
  [/hoodie/i, Shirt],
  [/gift card/i, Gift],
]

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
  const Icon = keywordIcons.find(([pattern]) => pattern.test(title))?.[1] ?? art.icon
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
      <div className="absolute -top-10 -right-10 size-40 rounded-full bg-white/40 blur-2xl dark:bg-white/5" />
      <div className="absolute -bottom-12 -left-8 size-36 rounded-full bg-white/50 blur-2xl dark:bg-white/5" />
      <Icon className={cn('relative size-16 opacity-80', iconClassName)} strokeWidth={1.25} />
    </div>
  )
}
