import { tableLineIndexes } from '@engines/parser/genericTable'
import { splitKeyValues } from '@engines/parser/keyValues'
import type { AsupSnapshot, Subsection } from '@/types/asup'

/** `cellMax`: slide table cells longer than this are clipped, so the section needs an Excel tab. */
export const ANNEX = { maxLines: 30, maxCols: 160, previewLines: 5, cellMax: 60 } as const

/** Slide geometry (inches) shared with the renderer, so `fits` means "fits on one slide". */
export const SLIDE_BODY = {
  height: 4.9,
  width: 12.333,
  rowH: 0.26,
  lineH: 0.2,
  titleH: 0.3,
} as const

export const CHAR_W = 0.085 // approx inches per 11pt Calibri character

/** Row heights: one line is `rowH`, each extra wrapped line of the longest clipped cell `lineH`. */
export const rowHeights = (rows: string[][], colW: number): number[] =>
  rows.map((r) => {
    const chars = Math.max(0, ...r.map((c) => Math.min(c.length, ANNEX.cellMax)))
    const lines = Math.max(1, Math.ceil((chars * CHAR_W) / (colW - 0.1)))
    return SLIDE_BODY.rowH + (lines - 1) * SLIDE_BODY.lineH
  })

function bodyHeight(subs: Subsection[]): number {
  const { rowH, lineH, titleH } = SLIDE_BODY
  return subs.reduce((h, s) => {
    const { pairs, rest } = splitKeyValues(freeLines(s))
    const free = rest.length
    return (
      h +
      (s.title ? titleH : 0) +
      s.tables.reduce((a, t) => a + (t.rows.length + 1) * rowH + 0.1, 0) +
      (pairs.length > 0 ? (pairs.length + 1) * rowH + 0.1 : 0) +
      (free > 0 ? free * lineH + 0.15 : 0)
    )
  }, 0)
}

export interface AnnexEntry {
  section: string
  lines: string[]
  subsections: Subsection[]
  fits: boolean
  sheet?: string
}

/** Excel-safe, unique tab name (max 31 chars); registers the result in `used`. */
export function sheetName(raw: string, used: Set<string>): string {
  const base = raw.replace(/[/\\?*[\]:]/g, '-')
  // Excel forbids leading/trailing apostrophes; trim after cutting (a cut can expose a space).
  const cut = (max: number) =>
    base
      .slice(0, max)
      .trim()
      .replace(/^'+|'+$/g, '')
      .trim()
  let name = cut(31)
  // Excel sheet names are case-insensitive: `used` holds lowercased keys.
  for (let n = 2; used.has(name.toLowerCase()); n++) {
    const suffix = `~${n}`
    name = cut(31 - suffix.length) + suffix
  }
  used.add(name.toLowerCase())
  return name
}

/** Non-table text of a subsection: the parser keeps table lines in `lines`, so drop them by position. */
export function freeLines(sub: Subsection): string[] {
  const used = tableLineIndexes(sub.lines)
  return sub.lines.filter((l, i) => !used.has(i) && l.trim() !== '')
}

export function planAnnex(snapshot: AsupSnapshot, systemIndex: number): AnnexEntry[] {
  const used = new Set<string>()
  return snapshot.sections.map((s) => {
    const lines = [...s.lines]
    while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop()
    // Key/value lines are drawn as a table, so they are height-checked like one.
    const hasTables = s.subsections.some(
      (x) => x.tables.length > 0 || splitKeyValues(freeLines(x)).pairs.length > 0,
    )
    const fits =
      lines.length <= ANNEX.maxLines &&
      lines.every((l) => l.length <= ANNEX.maxCols) &&
      (!hasTables || bodyHeight(s.subsections) <= SLIDE_BODY.height)
    const entry: AnnexEntry = { section: s.name, lines, subsections: s.subsections, fits }
    const longCell = s.subsections.some((x) =>
      x.tables.some((t) =>
        [t.columns, ...t.rows].some((r) => r.some((c) => c.length > ANNEX.cellMax)),
      ),
    )
    if (!fits || longCell) entry.sheet = sheetName(`S${systemIndex + 1} ${s.name}`, used)
    return entry
  })
}
