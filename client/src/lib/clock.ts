import { useSyncExternalStore } from 'react'

/**
 * Server-synchronised clock. Countdowns must agree across tabs and devices, so the client measures
 * its offset from the server (via the X-Server-Time header and the socket `hello`) and counts
 * down against server time rather than the local clock.
 */
let offsetMs = 0

export function syncServerTime(serverIso: string | null | undefined) {
  if (!serverIso) return
  const server = Date.parse(serverIso)
  if (!Number.isNaN(server)) offsetMs = server - Date.now()
}

export const serverNow = () => Date.now() + offsetMs

// One shared 1-second ticker for every countdown on the page.
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setInterval> | undefined
let tick = serverNow()

function subscribe(listener: () => void) {
  listeners.add(listener)
  if (!timer) {
    timer = setInterval(() => {
      tick = serverNow()
      listeners.forEach((l) => l())
    }, 1000)
  }
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0 && timer) {
      clearInterval(timer)
      timer = undefined
    }
  }
}

/** Current server time in ms, re-rendering once a second. */
export function useServerNow() {
  return useSyncExternalStore(subscribe, () => tick)
}
