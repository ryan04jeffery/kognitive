import { Monitor, Moon, Sun } from 'lucide-react'
import {
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu'
import { setTheme, useTheme, type ThemePreference } from '@/lib/theme'

const options: { value: ThemePreference; label: string; icon: typeof Sun }[] = [
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'system', label: 'System', icon: Monitor },
]

function ThemeRadioItems() {
  const { preference } = useTheme()
  return (
    <DropdownMenuRadioGroup
      value={preference}
      onValueChange={(v) => setTheme(v as ThemePreference)}
    >
      {options.map(({ value, label, icon: Icon }) => (
        <DropdownMenuRadioItem key={value} value={value}>
          <Icon /> {label}
        </DropdownMenuRadioItem>
      ))}
    </DropdownMenuRadioGroup>
  )
}

/** Theme choice as a submenu inside another dropdown (the user menu). */
export function ThemeSubmenu() {
  const { resolved } = useTheme()
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        {resolved === 'dark' ? <Moon /> : <Sun />} Appearance
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent>
        <ThemeRadioItems />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  )
}
