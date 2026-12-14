import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { FindingLevel } from '@/types/facts'
import type { DetailKey } from './keys'

export type Level = FindingLevel | 'ok'
export type Tone = Level | 'unknown' | 'primary' | 'accent' | 'muted'
/** `link` is the target View.id. */
export interface Tile {
  label: string
  value: string
  tone: Tone
  link?: string
}
export interface Fact {
  label: string
  value: string
  tone?: Tone
}
export interface ViewTable {
  title?: string
  headers: string[]
  rows: string[][]
  /** First-cell fill per row. */
  tones?: (Tone | undefined)[]
  /** Excel tab named in the truncation note. */
  sheet?: string
}
export interface Series {
  name: string
  values: number[]
  tone: Tone
  /** Per point (bar only), e.g. flagged MTrees orange. */
  tones?: Tone[]
  dashed?: boolean
}
export type Chart =
  | { kind: 'doughnut'; slices: { label: string; value: number; tone: Tone }[]; percent?: boolean }
  // categories in reading order (worst first); renderers handle orientation
  | { kind: 'bar'; horizontal: boolean; categories: string[]; series: Series[]; axis?: string }
  // thresholds = dashed series
  | { kind: 'line'; categories: string[]; series: Series[]; axis?: string }
  // cells in cols order; Tile.link targets a view id
  | {
      kind: 'lights'
      cols: string[]
      /** Excel tab holding rows the slide cannot show. */
      sheet?: string
      rows: { label: string; link?: string; cells: Tile[] }[]
      /** Colour key under the grid; an entry without tone is a plain note (e.g. what the number is). */
      legend?: { tone?: Tone; label: string }[]
    }
export type ViewKind = 'title' | 'fleet' | 'fleetAttention' | 'summary' | DetailKey | 'annex'
export interface View {
  /** Unique in the deck, also the web anchor: 's0-summary', 's0-annex-3'. */
  id: string
  kind: ViewKind
  /** Full message title, host included. */
  title: string
  subtitle?: string
  tiles: Tile[]
  charts: Chart[]
  tables: ViewTable[]
  facts: Fact[]
  /** Short free paragraph (annex only); rendered proportional, never mono. */
  text: string[]
  /** Footnotes. */
  notes: string[]
}
export type ViewBuilder = (sys: SystemDeckData, ctx: SlideCtx, sysIndex: number) => View
