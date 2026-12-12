import type { Tone } from '@engines/views/types'
import type { FindingLevel } from '@/types/facts'

/** Palette as pptxgenjs expects it: 6-char hex without `#`. Same as vsizer. */
export const THEME = {
  navy: '1E2761',
  ice: 'CADCFC',
  white: 'FFFFFF',
  darkText: '21295C',
  grey: '6B7291',
  lightBg: 'F5F7FC',
  green: '2E8B57',
  orange: 'E07B00',
  red: 'C0392B',
  gold: 'F9B935',
  teal: '02889C',
} as const

/** Light tint of `THEME.ice` for zebra table rows. */
export const ZEBRA = 'EEF2FB'

/** PowerPoint widescreen layout: 13.333 x 7.5 inches. */
export const SLIDE_W = 13.333
export const SLIDE_H = 7.5

export const FONT = 'Calibri'

export const LEVEL_COLOR: Record<FindingLevel | 'ok', string> = {
  ok: THEME.green,
  orange: THEME.orange,
  red: THEME.red,
}

export const TONE_COLOR: Record<Tone, string> = {
  ...LEVEL_COLOR,
  unknown: THEME.grey,
  primary: THEME.navy,
  accent: THEME.teal,
  muted: THEME.ice,
}
