import type { Section, Subsection } from '../../types/asup'
import { parseTables } from './genericTable'

const SECTION_RE = /^={10}\s+(.+?)\s+={10}\s*$/
const UNDERLINE_RE = /^-{4,}\s*$/

export function splitAsup(text: string): { preambleLines: string[]; sections: Section[] } {
  const all = text.replace(/\r\n/g, '\n').split('\n')
  const preambleLines: string[] = []
  const sections: Section[] = []
  let current: Section | undefined
  all.forEach((line, i) => {
    const m = SECTION_RE.exec(line)
    if (m) {
      current = { name: (m[1] ?? '').trim(), startLine: i + 1, lines: [], subsections: [] }
      sections.push(current)
    } else (current ? current.lines : preambleLines).push(line)
  })
  for (const s of sections) s.subsections = splitSubsections(s.lines)
  return { preambleLines, sections }
}

export function splitSubsections(lines: string[]): Subsection[] {
  const groups: { title: string; lines: string[] }[] = [{ title: '', lines: [] }]
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? ''
    if (line.trim() !== '' && !/^\s/.test(line) && UNDERLINE_RE.test(lines[i + 1] ?? '')) {
      groups.push({ title: line.trim(), lines: [] })
      i++ // skip the underline
    } else groups[groups.length - 1]?.lines.push(line)
  }
  return groups
    .filter((g, idx) => idx > 0 || g.lines.some((l) => l.trim() !== ''))
    .map((g) => ({ title: g.title, lines: g.lines, tables: parseTables(g.lines) }))
}
