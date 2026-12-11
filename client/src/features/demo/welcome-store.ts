import { useSyncExternalStore } from 'react'

/**
 * The "about this project" welcome: shown automatically once per browser, reopenable from the Demo
 * menu. A tiny external store so the header and the layout share one open state.
 */
const SEEN_KEY = 'auction-house:welcome-seen'
let open = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach((l) => l())

const hasSeen = () => {
  try {
    return localStorage.getItem(SEEN_KEY) === '1'
  } catch {
    return true // storage blocked: don't nag on every load
  }
}

export const welcome = {
  /** Opens the welcome if this browser hasn't seen it yet. */
  showIfNew: () => {
    if (!hasSeen() && !open) {
      open = true
      emit()
    }
  },
  open: () => {
    open = true
    emit()
  },
  close: () => {
    open = false
    try {
      localStorage.setItem(SEEN_KEY, '1')
    } catch {
      // ignore
    }
    emit()
  },
  subscribe: (listener: () => void) => {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
  isOpen: () => open,
}

export const useWelcomeOpen = () => useSyncExternalStore(welcome.subscribe, welcome.isOpen)
