const numberFormat = new Intl.NumberFormat('en-CA')

/** 1200 -> "1,200" */
export const formatAmount = (value: number) => numberFormat.format(value)

const pad = (n: number) => String(n).padStart(2, '0')

/**
 * Compact countdown: "3d 4h", "5h 07m", "12:09" (under an hour), "0:42".
 * Negative durations clamp to zero.
 */
export function formatCountdown(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const days = Math.floor(total / 86_400)
  const hours = Math.floor((total % 86_400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${pad(minutes)}m`
  return `${minutes}:${pad(seconds)}`
}

const relative = new Intl.RelativeTimeFormat('en', { numeric: 'auto' })

/** "2 hours ago", "in 5 minutes", "yesterday". */
export function formatRelative(targetMs: number, nowMs: number) {
  const diff = targetMs - nowMs
  const abs = Math.abs(diff)
  // Within a minute either way reads as "just now" (also absorbs small clock differences).
  if (abs < 60_000) return 'just now'
  const units: [Intl.RelativeTimeFormatUnit, number][] = [
    ['day', 86_400_000],
    ['hour', 3_600_000],
    ['minute', 60_000],
  ]
  for (const [unit, size] of units) {
    if (abs >= size) return relative.format(Math.round(diff / size), unit)
  }
  return 'just now'
}

const dateTime = new Intl.DateTimeFormat('en-CA', {
  weekday: 'short',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
})
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso))

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part.charAt(0).toUpperCase())
    .join('')

/** ISO timestamp -> value for <input type="datetime-local"> in the browser's time zone. */
export function toLocalInput(iso: string | Date) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** <input type="datetime-local"> value -> ISO timestamp (or null if blank / invalid). */
export function fromLocalInput(value: string) {
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}
