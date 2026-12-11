import { useSyncExternalStore } from 'react'

/** Light / dark / follow-the-system theme, persisted per browser. See public/theme-init.js. */
export type ThemePreference = 'light' | 'dark' | 'system'

const KEY = 'auction-house:theme'
const media = () => window.matchMedia('(prefers-color-scheme: dark)')
const listeners = new Set<() => void>()

function read(): ThemePreference {
  try {
    const saved = localStorage.getItem(KEY)
    return saved === 'light' || saved === 'dark' ? saved : 'system'
  } catch {
    return 'system'
  }
}

let preference = read()
const resolve = (p: ThemePreference) => (p === 'system' ? (media().matches ? 'dark' : 'light') : p)

function apply() {
  const resolved = resolve(preference)
  document.documentElement.classList.toggle('dark', resolved === 'dark')
  document.documentElement.style.colorScheme = resolved
  listeners.forEach((l) => l())
}

media().addEventListener('change', () => {
  if (preference === 'system') apply()
})

export function setTheme(next: ThemePreference) {
  preference = next
  try {
    if (next === 'system') localStorage.removeItem(KEY)
    else localStorage.setItem(KEY, next)
  } catch {
    // ignore
  }
  apply()
}

const subscribe = (l: () => void) => {
  listeners.add(l)
  return () => listeners.delete(l)
}

export function useTheme() {
  const pref = useSyncExternalStore(subscribe, () => preference)
  const resolved = useSyncExternalStore(subscribe, () => resolve(preference))
  return { preference: pref, resolved }
}
