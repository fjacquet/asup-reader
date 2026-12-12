import { ANNEX, freeLines, planAnnex, SLIDE_BODY } from '@engines/export/annex'
import { parseKeyValues } from '@engines/parser/keyValues'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { emptyView } from './helpers'
import type { View, ViewTable } from './types'

const DASHES = /^\s*-{3,}\s*$/

export { parseKeyValues }

const { rowH, lineH, titleH } = SLIDE_BODY
const WARNINGS_PER_VIEW = 12

/** Preview of a non-fitting section: first rows of each table, only the tables that fit `room`. */
function preview(tables: ViewTable[], room: number): ViewTable[] {
  const out: ViewTable[] = []
  let used = 0
  for (const tb of tables) {
    const rows = tb.rows.slice(0, ANNEX.previewLines)
    used += (tb.title ? titleH : 0) + (rows.length + 1) * rowH + 0.1
    if (used > room) break
    // The section's one "continued in Excel" note replaces per-table truncation notes.
    out.push({ ...tb, rows, sheet: undefined })
  }
  return out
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
    const tables = parts.flatMap((p) => p.tables)
    const shownText = e.fits ? text : text.slice(0, ANNEX.previewLines)
    return {
      ...emptyView(`s${sysIndex}-annex-${n}`, 'annex', t('annex.title', { section: e.section })),
      subtitle: identity.hostname,
      tables: e.fits
        ? tables
        : preview(tables, SLIDE_BODY.height - shownText.length * lineH - 0.25),
      text: shownText,
      notes: e.fits ? [] : [t('deck.badge.sheet', { sheet: e.sheet ?? '' })],
    }
  })
  const chunks = Array.from({ length: Math.ceil(warnings.length / WARNINGS_PER_VIEW) }, (_, k) =>
    warnings.slice(k * WARNINGS_PER_VIEW, (k + 1) * WARNINGS_PER_VIEW),
  )
  const warn = (rows: typeof warnings, k: number): View => ({
    ...emptyView(
      k === 0 ? `s${sysIndex}-annex-warnings` : `s${sysIndex}-annex-warnings-${k + 1}`,
      'annex',
      t('annex.warningsTitle'),
    ),
    subtitle: identity.hostname,
    tables: [
      {
        headers: [t('annex.col.section'), t('annex.col.message')],
        rows: rows.map((w) => [w.section ?? '', w.message]),
      },
    ],
  })
  return [
    ...sections,
    ...(chunks.length > 0
      ? chunks.map(warn)
      : [
          {
            ...emptyView(`s${sysIndex}-annex-warnings`, 'annex', t('annex.warningsTitle')),
            subtitle: identity.hostname,
            text: [t('annex.noWarnings')],
          },
        ]),
  ]
}
