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

const categoryIcons: Record<string, LucideIcon> = {
  Audio: Headphones,
  Tech: Cpu,
  Home: Armchair,
  Gaming: Gamepad2,
  Experiences: Ticket,
  Campus: GraduationCap,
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
 * Item image, or generated artwork when there is no photo: a line icon on a dotted paper plate,
 * like a catalogue placeholder. Consistent and lightweight, with no third-party image hosting.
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
  const Icon =
    keywordIcons.find(([pattern]) => pattern.test(title))?.[1] ?? categoryIcons[category] ?? Package
  return (
    <div
      role="img"
      aria-label={`${category} item: ${title}`}
      className={cn(
        'relative flex items-center justify-center overflow-hidden bg-secondary text-foreground/70',
        'bg-[radial-gradient(color-mix(in_oklch,var(--foreground)_14%,transparent)_1px,transparent_1.5px)] bg-[size:16px_16px]',
        className,
      )}
    >
      <Icon className={cn('size-16', iconClassName)} strokeWidth={1.1} />
    </div>
  )
}
