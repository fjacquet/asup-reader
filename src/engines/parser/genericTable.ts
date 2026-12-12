import type { Table } from '@/types/asup'

const SEP = /^\s*-+(\s+-+)+\s*$/
const MAX_HEADER = 3

function spansOf(sep: string): number[] {
  return [...sep.matchAll(/-+/g)].map((m) => m.index)
}

function cells(line: string, starts: number[]): string[] {
  return starts.map((s, i) => line.slice(s, starts[i + 1]).trim())
}

// Header phrases go to the span they overlap most, tolerating labels that start one column early.
function headerCells(line: string, starts: number[]): string[] {
  const out = starts.map(() => '')
  for (const m of line.matchAll(/\S+(?: \S+)*/g)) {
    const a = m.index
    const b = a + m[0].length
    let best = 0
    let bestOverlap = -1
    starts.forEach((s, k) => {
      const overlap = Math.min(b, starts[k + 1] ?? Infinity) - Math.max(a, s)
      if (overlap > bestOverlap) [best, bestOverlap] = [k, overlap]
    })
    out[best] = `${out[best]} ${m[0]}`.trim()
  }
  return out
}

/** Tables found in `lines`, plus the indexes of every line they consume (header, separators, rows). */
function scan(lines: string[]): { tables: Table[]; used: Set<number> } {
  const tables: Table[] = []
  const used = new Set<number>()
  for (let i = 0; i < lines.length; i++) {
    const sep = lines[i] ?? ''
    if (!SEP.test(sep)) continue
    const starts = spansOf(sep)

    const above: number[] = []
    for (let h = i - 1; h >= 0 && above.length < MAX_HEADER; h--) {
      if ((lines[h] ?? '').trim() === '') break
      above.unshift(h)
    }
    // Top lines with fewer than 2 cells are prose; a 1-cell line under a 2-cell line stays (wrapped label).
    const wide = (h: number) => headerCells(lines[h] ?? '', starts).filter(Boolean).length >= 2
    const first = above.findIndex(wide)
    const kept = first < 0 ? [] : above.slice(first)
    const header = kept.map((h) => headerCells(lines[h] ?? '', starts))
    for (const h of kept) used.add(h)
    const columns = starts.map((_, k) =>
      header
        .map((r) => r[k])
        .filter(Boolean)
        .join(' '),
    )

    const rows: string[][] = []
    let j = i + 1
    while (j < lines.length && (lines[j] ?? '').trim() !== '' && !SEP.test(lines[j] ?? '')) {
      rows.push(cells(lines[j] ?? '', starts))
      used.add(j)
      j++
    }
    used.add(i)
    tables.push({ columns, rows })
    // consume the closing separator so it is not read as a new table
    i = j < lines.length && SEP.test(lines[j] ?? '') ? j : j - 1
    if (i === j) used.add(j)
  }
  return { tables, used }
}

/** Parse every fixed-width table (dashed separator under a header) found in `lines`. */
export const parseTables = (lines: string[]): Table[] => scan(lines).tables

/** Indexes of the `lines` that belong to a table (header, separators, rows). */
export const tableLineIndexes = (lines: string[]): Set<number> => scan(lines).used
