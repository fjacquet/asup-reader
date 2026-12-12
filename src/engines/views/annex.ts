import { ANNEX, freeLines, planAnnex } from '@engines/export/annex'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { emptyView } from './helpers'
import type { View, ViewTable } from './types'

const KV = [/^\s*([A-Z_][A-Z0-9_]*)=(.*)$/, /^\s*([^:]{1,40}):\s+(\S.*)$/]
const DASHES = /^\s*-{3,}\s*$/

const pairOf = (line: string): [string, string] | undefined => {
  for (const re of KV) {
    const m = re.exec(line)
    if (m) return [(m[1] ?? '').trim(), (m[2] ?? '').trim()]
  }
}

/** Key/value lines, only in runs of 2 or more; a lone `Key: value` line stays prose. */
export function parseKeyValues(lines: string[]): { pairs: [string, string][]; rest: string[] } {
  const pairs: [string, string][] = []
  const rest: string[] = []
  let run: [string, string][] = []
  let runLines: string[] = []
  const flush = () => {
    if (run.length >= 2) pairs.push(...run)
    else rest.push(...runLines)
    run = []
    runLines = []
  }
  for (const line of lines) {
    const p = pairOf(line)
    if (p) {
      run.push(p)
      runLines.push(line)
    } else {
      flush()
      rest.push(line)
    }
  }
  flush()
  return { pairs, rest }
}

export function annexViews(sys: SystemDeckData, { t }: SlideCtx, sysIndex: number): View[] {
  const { identity, warnings } = sys.history.latest
  const sections = planAnnex(sys.history.latest, sysIndex).map((e, n): View => {
    const subs = e.subsections.length ? e.subsections : [{ title: '', lines: e.lines, tables: [] }]
    const parts = subs.map((sub) => {
      const { pairs, rest } = parseKeyValues(freeLines(sub))
      const tables: ViewTable[] = sub.tables.map((tb) => ({
        headers: tb.columns,
        rows: tb.rows,
        sheet: e.sheet,
      }))
      if (pairs.length > 0)
        tables.push({
          headers: [t('value.identity.field'), t('value.identity.value')],
          rows: pairs,
          sheet: e.sheet,
        })
      const lines = rest.filter((l) => !DASHES.test(l)).map((l) => l.slice(0, ANNEX.maxCols))
      const first = tables[0]
      if (first && sub.title) first.title = sub.title
      return { tables, text: first || !sub.title ? lines : [sub.title, ...lines] }
    })
    const text = parts.flatMap((p) => p.text)
    return {
      ...emptyView(`s${sysIndex}-annex-${n}`, 'annex', t('annex.title', { section: e.section })),
      subtitle: identity.hostname,
      tables: parts.flatMap((p) => p.tables),
      text: e.fits ? text : text.slice(0, ANNEX.previewLines),
      notes: e.fits ? [] : [t('deck.badge.sheet', { sheet: e.sheet ?? '' })],
    }
  })
  const warn: View = {
    ...emptyView(`s${sysIndex}-annex-warnings`, 'annex', t('annex.warningsTitle')),
    subtitle: identity.hostname,
    tables:
      warnings.length > 0
        ? [
            {
              headers: [t('annex.col.section'), t('annex.col.message')],
              rows: warnings.map((w) => [w.section ?? '', w.message]),
            },
          ]
        : [],
    text: warnings.length > 0 ? [] : [t('annex.noWarnings')],
  }
  return [...sections, warn]
}
