import type { Tone } from '@engines/views/types'
import type { FindingLevel } from '@/types/facts'

/** Palette as pptxgenjs expects it: 6-char hex without `#`. Same as vsizer. */
export const THEME = {
  primary: '2F6F7E',
  accent: '8FB8C9',
  text: '2B3440',
  sub: '6B7480',
  surface: 'F7F8FA',
  track: 'E3E7EC',
  ok: '5A9E7C',
  orange: 'E3A23B',
  red: 'D9624E',
  unknown: 'B8BEC7',
  white: 'FFFFFF',
} as const

/** Light tint of `THEME.track` for zebra table rows. */
export const ZEBRA = 'F1F3F6'

/** PowerPoint widescreen layout: 13.333 x 7.5 inches. */
export const SLIDE_W = 13.333
export const SLIDE_H = 7.5

export const FONT = 'Calibri'

export const LEVEL_COLOR: Record<FindingLevel | 'ok', string> = {
  ok: THEME.ok,
  orange: THEME.orange,
  red: THEME.red,
}

export const TONE_COLOR: Record<Tone, string> = {
  ...LEVEL_COLOR,
  unknown: THEME.unknown,
  primary: THEME.primary,
  accent: THEME.accent,
  muted: THEME.track,
}
