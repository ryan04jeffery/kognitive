import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'
import { Toaster as Sonner, type ToasterProps } from 'sonner'
import { useTheme } from '@/lib/theme'

const Toaster = ({ ...props }: ToasterProps) => {
  const { resolved } = useTheme()
  return (
    <Sonner
      theme={resolved}
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          // Light-mode rich-colour toast text, darkened from Sonner's defaults to reach 4.5:1.
          // Sonner's own dark-mode colours already pass, so they are left alone.
          ...(resolved === 'light' && {
            '--success-text': 'oklch(0.42 0.12 155)',
            '--info-text': 'oklch(0.45 0.15 250)',
            '--warning-text': 'oklch(0.45 0.12 60)',
            '--error-text': 'oklch(0.48 0.2 25)',
          }),
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
