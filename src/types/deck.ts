import type { FailedFile, SystemHistory } from './asup'
import type { SystemAnalysis } from './facts'
import type { FiferExtras } from './fifer'

export const UNITS = ['binary', 'decimal'] as const
export type Units = (typeof UNITS)[number]
export const LANGS = ['fr', 'en', 'de', 'it'] as const
export type Lang = (typeof LANGS)[number]
export type Translate = (key: string, vars?: Record<string, string | number>) => string

export interface SystemDeckData {
  history: SystemHistory
  analysis: SystemAnalysis
  fifer?: FiferExtras
}
export interface DeckInput {
  systems: SystemDeckData[]
  failedFiles: FailedFile[]
  customer: string
  lang: Lang
  annex: boolean
  units: Units
  now: Date
}
export interface Fmt {
  num(n: number | undefined, digits?: number): string
  pct(n: number | undefined, digits?: number): string
  gib(n: number | undefined): string
  big(gib: number): number
  small(gib: number): number
  unit: { small: string; big: string }
  factor(n: number | undefined): string
  date(iso: string | undefined): string
}
export interface SlideCtx {
  t: Translate
  fmt: Fmt
  lang: Lang
  now: Date
}
