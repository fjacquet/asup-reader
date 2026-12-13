import { buildWorkbook } from '@engines/export/xlsx/build'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createT } from '@/i18n'
import type { DeckInput, Lang } from '@/types/deck'
import { minimalSystem, richSystem } from '../../test/deck'
import { fiferSystem } from '../../test/fifer'
import { buildViews } from './build'

const input = (systems: DeckInput['systems'], lang: Lang): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'ACME',
  lang,
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
})

const cases: [string, () => DeckInput['systems']][] = [
  ['default ASUP', () => [richSystem()]],
  ['two systems', () => [richSystem(), minimalSystem()]],
  ['fifer', () => [fiferSystem()]],
]

describe('every deck table points to its Excel tab', () => {
  for (const lang of ['fr', 'en'] as const) {
    for (const [name, systems] of cases) {
      it(`${name} (${lang})`, () => {
        const i = input(systems(), lang)
        const t = createT(lang)
        const tabs = XLSX.read(buildWorkbook(i, t), { type: 'array' }).SheetNames
        const sheets = buildViews(i, t)
          .filter((v) => v.kind !== 'annex' && v.kind !== 'title')
          .flatMap((v) => v.tables.map((tb) => tb.sheet))
        expect(sheets.filter((s) => s === undefined || !tabs.includes(s))).toEqual([])
      })
    }
  }
})

describe('sparse input leaves no empty slide', () => {
  for (const lang of ['fr', 'en'] as const) {
    it(`minimal (${lang})`, () => {
      const views = buildViews(input([minimalSystem()], lang), createT(lang)).filter(
        (v) => v.kind !== 'annex' && v.kind !== 'title',
      )
      const bare = views.filter(
        (v) => !v.tiles.length && !v.charts.length && !v.facts.length && !v.text.length,
      )
      expect(bare.map((v) => v.kind)).toEqual([])
      // A footnoted tab must hold rows.
      expect(views.flatMap((v) => v.tables.filter((tb) => tb.sheet && !tb.rows.length))).toEqual([])
    })
  }
})
