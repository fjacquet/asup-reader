import type { AsupSnapshot, Section, Subsection, Table } from '@/types/asup'

export function findSection(snap: AsupSnapshot, name: string): Section | undefined {
  return snap.sections.find((s) => s.name === name)
}

export function findSubsection(snap: AsupSnapshot, title: string): Subsection | undefined {
  for (const sec of snap.sections) {
    const sub = sec.subsections.find((s) => s.title === title)
    if (sub) return sub
  }
  return undefined
}

export function num(s: string | undefined): number | undefined {
  if (s === undefined) return undefined
  const t = s.trim().replace(/,/g, '').replace(/%/g, '').replace(/x$/, '')
  if (t === '' || !/^-?\d+(\.\d+)?$/.test(t)) return undefined
  return Number(t)
}

export function parseKeyValues(lines: string[]): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of lines) {
    const m = /^\s*([^:]+?):\s+(.*\S)\s*$/.exec(line) ?? /^\s*(\S.*?\S)\s{2,}(\S.*?)\s*$/.exec(line)
    const key = m?.[1]?.trim()
    const value = m?.[2]
    if (key !== undefined && value !== undefined && !(key in out)) out[key] = value
  }
  return out
}

export function parseRegistry(snap: AsupSnapshot): Record<string, string> {
  const out: Record<string, string> = {}
  for (const line of findSection(snap, 'REGISTRY')?.lines ?? []) {
    const m = /^\s*(\S+)\s*=\s*(.*?)\s*$/.exec(line)
    if (m?.[1] !== undefined && m[2] !== undefined) out[m[1]] = m[2]
  }
  return out
}

export function firstTable(sub: Subsection | undefined): Table | undefined {
  return sub?.tables[0]
}
