import type { Tone } from '@engines/views/types'

export const TONE_VAR: Record<Tone, string> = {
  ok: 'var(--color-green)',
  orange: 'var(--color-orange)',
  red: 'var(--color-red)',
  unknown: 'var(--color-grey)',
  primary: 'var(--color-navy)',
  accent: 'var(--color-teal)',
  muted: 'var(--color-ice)',
}
