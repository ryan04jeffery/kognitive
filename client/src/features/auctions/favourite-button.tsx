import { Heart } from 'lucide-react'
import { cn } from '@/lib/utils'
import { useToggleMarker } from './queries'

export function FavouriteButton({
  auctionId,
  isFavourite,
  title,
  className,
}: {
  auctionId: string
  isFavourite: boolean
  title: string
  className?: string
}) {
  const toggle = useToggleMarker('favourite')
  return (
    <button
      type="button"
      aria-pressed={isFavourite}
      aria-label={isFavourite ? `Remove ${title} from favourites` : `Add ${title} to favourites`}
      onClick={(event) => {
        event.preventDefault() // inside a card link
        toggle.mutate({ auctionId, on: !isFavourite })
      }}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-full bg-background/90 shadow-sm ring-1 ring-black/5 backdrop-blur dark:ring-white/10 transition-colors hover:bg-background focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        className,
      )}
    >
      <Heart
        className={cn(
          'size-4 transition',
          isFavourite ? 'fill-rose-500 text-rose-500' : 'text-muted-foreground',
        )}
      />
    </button>
  )
}
