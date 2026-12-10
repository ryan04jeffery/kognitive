import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { setTheme, useTheme } from '@/lib/theme'

/**
 * One-click light/dark switch for the landing page. Deliberately not a dropdown: the landing page
 * is in the first-load bundle, and the full Light/Dark/System menu lives in the signed-in user menu.
 */
export function ThemeToggle() {
  const { resolved } = useTheme()
  const next = resolved === 'dark' ? 'light' : 'dark'
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={`Switch to ${next} theme`}
      onClick={() => setTheme(next)}
    >
      {resolved === 'dark' ? <Moon /> : <Sun />}
    </Button>
  )
}
