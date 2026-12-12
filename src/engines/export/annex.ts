import type { AsupSnapshot, Subsection } from '@/types/asup'

export const ANNEX = { maxLines: 30, maxCols: 160, previewLines: 5 } as const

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

const SEP_RE = /^\s*-+(\s+-+)+\s*$/

/** Non-table text of a subsection: the parser keeps table lines in `lines`, so drop them here. */
export function freeLines(sub: Subsection): string[] {
  const rowsOf = sub.tables.flatMap((t) => [t.columns, ...t.rows])
  const inOrder = (line: string, cells: string[]) => {
    let from = 0
    for (const c of cells.filter((x) => x !== '')) {
      const at = line.indexOf(c, from)
      if (at < 0) return false
      from = at + c.length
    }
    return true
  }
  return sub.lines.filter(
    (l) =>
      l.trim() !== '' &&
      !SEP_RE.test(l) &&
      !rowsOf.some((cells) => cells.some((c) => c !== '') && inOrder(l, cells)),
  )
}

export function planAnnex(snapshot: AsupSnapshot, systemIndex: number): AnnexEntry[] {
  const used = new Set<string>()
  return snapshot.sections.map((s) => {
    const lines = [...s.lines]
    while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop()
    const fits = lines.length <= ANNEX.maxLines && lines.every((l) => l.length <= ANNEX.maxCols)
    const entry: AnnexEntry = { section: s.name, lines, subsections: s.subsections, fits }
    if (!fits) entry.sheet = sheetName(`S${systemIndex + 1} ${s.name}`, used)
    return entry
  })
}
