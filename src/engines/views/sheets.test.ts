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
        const missing = buildViews(i, t)
          .filter((v) => v.kind !== 'annex' && v.kind !== 'title')
          .flatMap((v) => v.tables.map((tb) => `${v.id}/${tb.title ?? ''}: ${tb.sheet}`))
          .filter((s, n, all) => all.indexOf(s) === n)
          .filter((s) => !tabs.includes(s.split(': ').slice(1).join(': ')))
        expect(missing).toEqual([])
      })
    }
  }
})
