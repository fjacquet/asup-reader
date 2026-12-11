import type { AsupSnapshot } from '@/types/asup'

export const ANNEX = { maxLines: 30, maxCols: 160, previewLines: 5 } as const

export interface AnnexEntry {
  section: string
  lines: string[]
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

export function planAnnex(snapshot: AsupSnapshot, systemIndex: number): AnnexEntry[] {
  const used = new Set<string>()
  return snapshot.sections.map((s) => {
    const lines = [...s.lines]
    while (lines.length > 0 && (lines[lines.length - 1] ?? '').trim() === '') lines.pop()
    const fits = lines.length <= ANNEX.maxLines && lines.every((l) => l.length <= ANNEX.maxCols)
    const entry: AnnexEntry = { section: s.name, lines, fits }
    if (!fits) entry.sheet = sheetName(`S${systemIndex + 1} ${s.name}`, used)
    return entry
  })
}
