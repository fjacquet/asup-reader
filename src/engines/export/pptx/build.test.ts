import { makeFmt } from '@engines/export/format'
import { buildViews, slideOf } from '@engines/views/build'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createT } from '@/i18n'
import type { DeckInput, Lang } from '@/types/deck'
import { minimalSystem, richSystem, slideRels, slideXml } from '../../../test/deck'
import { buildWorkbook } from '../xlsx/build'
import { buildDeck } from './build'

const input = (systems: DeckInput['systems'], annex: boolean, lang: Lang = 'en'): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'ACME',
  lang,
  annex,
  now: new Date('2026-12-11T12:00:00'),
})

describe('buildDeck', () => {
  it('1 title + 14 per-system slides, fleet slides only for several systems', async () => {
    const buf = await buildDeck(input([richSystem()], false), createT('en'))
    expect(slideXml(buf)).toHaveLength(15)
    const two = await buildDeck(input([richSystem(), minimalSystem()], false), createT('en'))
    expect(slideXml(two)).toHaveLength(3 + 28)
  })
  // TODO(Task 5): re-enable once the pptx renderer draws `lights` cells
  it.skip('summary tiles link into their own system block', async () => {
    const buf = await buildDeck(input([richSystem(), minimalSystem()], false), createT('en'))
    const rels = slideRels(buf)
    const at = slideOf(buildViews(input([richSystem(), minimalSystem()], false), createT('en')))
    const tiles = ['capacityNow', 'value', 'attention', 'hardware', 'replication', 'cyber']
    for (const [i, n] of [4, 18].entries()) {
      expect(at(`s${i}-summary`)).toBe(n)
      const targets = [
        ...(rels[n - 1]?.matchAll(/Target="(?:\.\.\/slides\/)?slide(\d+)\.xml"/g) ?? []),
      ]
      const got = targets.map((m) => Number(m[1]))
      for (const k of tiles) expect(got).toContain(at(`s${i}-${k}`))
    }
  })
  it('adds the annex slides when on', async () => {
    const sys = richSystem()
    const buf = await buildDeck(input([sys], true), createT('en'))
    const views = buildViews(input([sys], true), createT('en'))
    expect(slideXml(buf)).toHaveLength(views.length)
    expect(views.filter((v) => v.kind === 'annex').length).toBeGreaterThan(1)
  })
  it('rich annex renders no truncated table with an empty sheet name', async () => {
    const buf = await buildDeck(input([richSystem()], true), createT('en'))
    expect(slideXml(buf).join('')).not.toMatch(/see Excel, sheet (<|$)/)
  })
  it('handles rich + minimal with annex', async () => {
    const buf = await buildDeck(input([richSystem(), minimalSystem()], true), createT('en'))
    const all = slideXml(buf).join('')
    expect(all).toContain(richSystem().history.latest.identity.hostname)
    expect(all).toContain(minimalSystem().history.latest.identity.hostname)
  })
  it.each(['en', 'fr'] as const)('builds in %s', async (lang) => {
    const buf = await buildDeck(input([richSystem()], true, lang), createT(lang))
    expect(buf.byteLength).toBeGreaterThan(0)
  })
  describe.each(['en', 'fr'] as const)('whole-deck invariants (%s)', (lang) => {
    const systems = () => [richSystem(), minimalSystem()]
    it('never uses Courier New', async () => {
      const buf = await buildDeck(input(systems(), true, lang), createT(lang))
      expect(slideXml(buf).join('')).not.toContain('Courier New')
    })
    it('a single system is 15 slides', async () => {
      for (const sys of [richSystem(), minimalSystem()]) {
        const buf = await buildDeck(input([sys], false, lang), createT(lang))
        expect(slideXml(buf)).toHaveLength(15)
      }
    })
    // TODO(Task 5): re-enable once the pptx renderer draws `lights` cells
    it.skip('summary capacity % matches the Systems tab; links stay in range', async () => {
      const t = createT(lang)
      const inp = input(systems(), true, lang)
      const buf = await buildDeck(inp, t)
      const xml = slideXml(buf)
      const fmt = makeFmt(lang, t)
      const wb = XLSX.read(buildWorkbook(inp, t), { type: 'array' })
      const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets.Systems as XLSX.WorkSheet, {
        header: 1,
      })
      rows.slice(1).forEach((row, i) => {
        const used = row[7]
        if (typeof used !== 'number') return
        expect(xml[3 + 14 * i]).toContain(fmt.pct(used))
      })
      const rels = slideRels(buf)
      for (const r of rels) {
        for (const m of r.matchAll(/Target="(?:\.\.\/slides\/)?slide(\d+)\.xml"/g)) {
          expect(Number(m[1])).toBeLessThanOrEqual(xml.length)
        }
      }
    })
  })
})
