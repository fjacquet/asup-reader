import type { Tone } from '@engines/views/types'

export const TONE_VAR: Record<Tone, string> = {
  ok: 'var(--color-ok)',
  orange: 'var(--color-orange)',
  red: 'var(--color-red)',
  unknown: 'var(--color-unknown)',
  primary: 'var(--color-primary)',
  accent: 'var(--color-accent)',
  muted: 'var(--color-track)',
}
