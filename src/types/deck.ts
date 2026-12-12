import type { FailedFile, SystemHistory } from './asup'
import type { SystemAnalysis } from './facts'
import type { FiferExtras } from './fifer'

export type Lang = 'fr' | 'en'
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
  now: Date
}
export interface Fmt {
  num(n: number | undefined, digits?: number): string
  pct(n: number | undefined, digits?: number): string
  gib(n: number | undefined): string
  factor(n: number | undefined): string
  date(iso: string | undefined): string
}
export interface SlideCtx {
  t: Translate
  fmt: Fmt
  lang: Lang
  now: Date
}
