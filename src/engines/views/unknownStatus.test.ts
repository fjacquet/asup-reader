import { buildWorkbook } from '@engines/export/xlsx/build'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import type { DeckInput, SystemDeckData } from '@/types/deck'
import { minimalSystem, testCtx } from '../../test/deck'
import { fiferSystem } from '../../test/fifer'
import { fleetAttentionView, fleetView, titleView } from './fleet'
import { systemLevel } from './helpers'
import { summaryView } from './summary'

const ctx = testCtx()
const { t } = ctx
const clean = (s: SystemDeckData): SystemDeckData => ({
  ...s,
  analysis: { ...s.analysis, findings: [] },
})
const input = (systems: SystemDeckData[]): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'X',
  lang: 'en',
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
})
const unknownWord = t('deck.status.unknown')
const okWord = t('deck.status.ok')

describe('fifer with no findings is unknown, never ok', () => {
  const fifer = clean(fiferSystem())
  it('systemLevel', () => expect(systemLevel(fifer)).toBe('unknown'))
  it('summary title', () => {
    const title = summaryView(fifer, ctx, 0).title
    expect(title.endsWith(okWord)).toBe(false)
    expect(title.endsWith(unknownWord)).toBe(true)
  })
  it('fleet title tiles', () => {
    const tiles = titleView(input([fifer]), ctx).tiles
    expect(tiles.some((x) => x.tone === 'ok')).toBe(false)
    expect(tiles.find((x) => x.label === t('fleet.tile.status'))?.value).toBe(unknownWord)
  })
  it('fleet rows, alerts cell and attention tones', () => {
    const table = fleetView(input([fifer]), ctx).tables[0]
    expect(table?.rows[0]?.[0]).toBe(unknownWord)
    expect(table?.rows[0]?.[7]).toBe(t('fifer.notProvided.value'))
    expect(table?.tones).toEqual(['unknown'])
    expect(fleetAttentionView(input([fifer]), ctx).tables[0]?.tones).toEqual(['unknown'])
  })
  it('xlsx Systems status', () => {
    const wb = XLSX.read(buildWorkbook(input([fifer]), t))
    const rows = XLSX.utils.sheet_to_json<string[]>(wb.Sheets.Systems as XLSX.WorkSheet, {
      header: 1,
    })
    expect(rows[1]?.at(-1)).toBe(unknownWord)
  })
  it('fleet ranks red > orange > unknown > ok', () => {
    const asup = clean(minimalSystem())
    expect(titleView(input([asup, fifer]), ctx).tiles[0]?.tone).toBe('unknown')
  })
})

describe('ASUP system without findings stays ok', () => {
  const asup = clean(minimalSystem())
  it('is ok everywhere', () => {
    expect(systemLevel(asup)).toBe('ok')
    expect(summaryView(asup, ctx, 0).title.endsWith(okWord)).toBe(true)
    expect(fleetView(input([asup]), ctx).tables[0]?.rows[0]?.[0]).toBe(okWord)
    expect(titleView(input([asup]), ctx).tiles[0]?.tone).toBe('ok')
  })
})
