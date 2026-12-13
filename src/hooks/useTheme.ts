import { useEffect } from 'react'
import { useAsupStore } from '@/store/asupStore'

/** Applies theme and language to <html>; 'auto' removes data-theme so the OS preference wins. */
export function useTheme(): void {
  const theme = useAsupStore((s) => s.theme)
  const lang = useAsupStore((s) => s.lang)
  useEffect(() => {
    const root = document.documentElement
    if (theme === 'auto') delete root.dataset.theme
    else root.dataset.theme = theme
  }, [theme])
  useEffect(() => {
    document.documentElement.lang = lang
  }, [lang])
}
