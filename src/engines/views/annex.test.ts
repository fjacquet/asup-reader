import { planAnnex } from '@engines/export/annex'
import { splitSubsections } from '@engines/parser/splitSections'
import { describe, expect, it } from 'vitest'
import type { SystemDeckData } from '@/types/deck'
import { minimalSystem, richSystem, testCtx } from '../../test/deck'
import { annexViews, parseKeyValues } from './annex'

const ctx = testCtx()
const { t } = ctx

function withSection(name: string, lines: string[]): SystemDeckData {
  const sys = richSystem()
  const latest = {
    ...sys.history.latest,
    sections: [{ name, startLine: 0, lines, subsections: splitSubsections(lines) }],
  }
  return { ...sys, history: { ...sys.history, latest } }
}

describe('parseKeyValues', () => {
  it('takes runs of 2+ key/value lines, leaves the rest', () => {
    const r = parseKeyValues([
      'A=1',
      'B= x y',
      'prose line',
      'Since:   Aug 06',
      'System availability    99.9%',
    ])
    expect(r.pairs).toEqual([
      ['A', '1'],
      ['B', 'x y'],
    ])
    expect(r.rest).toEqual(['prose line', 'Since:   Aug 06', 'System availability    99.9%'])
  })
  it('keeps a single isolated Key: value line in rest', () => {
    const r = parseKeyValues(['hello', 'Mode: fast', 'bye'])
    expect(r.pairs).toEqual([])
    expect(r.rest).toEqual(['hello', 'Mode: fast', 'bye'])
  })
  it('pairs a run of colon lines', () => {
    expect(parseKeyValues(['Mode: fast', 'Size: 5']).pairs).toEqual([
      ['Mode', 'fast'],
      ['Size', '5'],
    ])
  })
})

describe('annexViews on rich', () => {
  const sys = richSystem()
  const views = annexViews(sys, ctx, 0)
  const plan = planAnnex(sys.history.latest, 0)

  it('one view per section plus a last warnings view', () => {
    expect(views).toHaveLength(plan.length + 1)
    expect(views.at(-1)?.id).toBe('s0-annex-warnings')
    expect(views[0]?.id).toBe('s0-annex-0')
    expect(views.every((v) => v.kind === 'annex')).toBe(true)
    expect(views[0]?.subtitle).toBe(sys.history.latest.identity.hostname)
  })
  it('GENERAL INFO has a field/value table with HOSTNAME', () => {
    const i = plan.findIndex((e) => e.section.includes('GENERAL INFO'))
    const tb = views[i]?.tables.find((x) => x.headers[0] === t('value.identity.field'))
    expect(tb?.headers[1]).toBe(t('value.identity.value'))
    expect(tb?.rows.some((r) => r[0] === 'HOSTNAME')).toBe(true)
  })
  it('no dash-only text, no empty header row', () => {
    for (const v of views) {
      expect(v.text.some((l) => /^\s*-{3,}\s*$/.test(l))).toBe(false)
      for (const tb of v.tables) expect(tb.headers.some(Boolean)).toBe(true)
    }
  })
  it('sheet note only on sections that do not fit; tables carry the sheet', () => {
    plan.forEach((e, i) => {
      const note = e.sheet ? t('deck.badge.sheet', { sheet: e.sheet }) : undefined
      expect(views[i]?.notes.includes(note ?? '\0')).toBe(!e.fits)
      if (e.fits) expect(views[i]?.notes).toEqual([])
      for (const tb of views[i]?.tables ?? []) expect(tb.sheet).toBe(e.sheet)
    })
  })
})

describe('annexViews', () => {
  it('cuts text of a long section to the preview and notes the sheet', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `big-line-${i + 1}`)
    const v = annexViews(withSection('BIG', lines), ctx, 1)[0]
    expect(v?.id).toBe('s1-annex-0')
    expect(v?.text).toHaveLength(5)
    expect(v?.notes).toEqual([t('deck.badge.sheet', { sheet: 'S2 BIG' })])
  })
  it('keeps a subsection title as text when it has no table or pairs', () => {
    const v = annexViews(withSection('X', ['Mini Show', '---------', 'hello world']), ctx, 0)[0]
    expect(v?.text).toEqual(['Mini Show', 'hello world'])
  })
  it('puts the title on the first table', () => {
    const v = annexViews(
      withSection('X', ['Mini Show', '---------', 'Name   Size', '----   ----', 'a      1']),
      ctx,
      0,
    )[0]
    expect(v?.tables[0]?.title).toBe('Mini Show')
    expect(v?.tables[0]?.rows).toEqual([['a', '1']])
  })
  it('warnings: one row each, or noWarnings text', () => {
    const sys = richSystem()
    const w = (warnings: { section?: string; message: string }[]) =>
      annexViews(
        { ...sys, history: { ...sys.history, latest: { ...sys.history.latest, warnings } } },
        ctx,
        0,
      ).at(-1)
    const some = w([{ section: 'S', message: 'odd' }, { message: 'm2' }])
    expect(some?.title).toBe(t('annex.warningsTitle'))
    expect(some?.tables[0]?.headers).toEqual([t('annex.col.section'), t('annex.col.message')])
    expect(some?.tables[0]?.rows).toEqual([
      ['S', 'odd'],
      ['', 'm2'],
    ])
    expect(w([])?.text).toEqual([t('annex.noWarnings')])
    expect(w([])?.tables).toEqual([])
  })
  it('builds on the minimal fixture without undefined', () => {
    const s = JSON.stringify(annexViews(minimalSystem(), ctx, 0))
    expect(s).not.toMatch(/undefined|NaN/)
  })
})
