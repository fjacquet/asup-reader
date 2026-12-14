import { buildDeck } from '@engines/export/pptx/build'
import { buildWorkbook } from '@engines/export/xlsx/build'
import { buildViews } from '@engines/views/build'
import { DETAIL_KEYS } from '@engines/views/keys'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createT } from '@/i18n'
import type { SnapshotDigest } from '@/types/asup'
import type { DeckInput } from '@/types/deck'
import { resilienceSystem, slideXml } from './deck'

const input: DeckInput = {
  systems: [resilienceSystem()],
  failedFiles: [],
  customer: 'X',
  lang: 'en',
  annex: false,
  units: 'binary',
  now: new Date('2026-12-14T12:00:00'),
}
const t = createT('en')

describe('resilience fixture end to end', () => {
  it('orders the slides title, summary, then DETAIL_KEYS', async () => {
    const ids = buildViews(input, t).map((v) => v.id)
    expect(ids).toEqual(['title', 's0-summary', ...DETAIL_KEYS.map((k) => `s0-${k}`)])
    const at = (k: string) => ids.indexOf(`s0-${k}`)
    for (const a of ['protection', 'replicationDetail', 'immutability'])
      for (const b of ['hardware', 'storageTrend', 'enclosure', 'networkTopology'])
        expect(at(a)).toBeLessThan(at(b))
    for (const k of ['fileAge', 'history']) expect(at('networkTopology')).not.toBe(at(k))
    expect(at('fileAge')).toBeLessThan(at('history'))
    expect(ids.slice(-2)).toEqual(['s0-history', 's0-attention'])
    expect(slideXml(await buildDeck(input, t))).toHaveLength(ids.length)
  })

  it('writes every new tab with at least one data row', () => {
    // The single-snapshot fixture has no trend or history; synthetic daily digests supply them.
    const sys = resilienceSystem()
    const d0 = sys.history.digests[0] as SnapshotDigest
    const day = (i: number): SnapshotDigest => ({
      ...d0,
      date: `2026-12-${String(10 + i).padStart(2, '0')}`,
      epoch: d0.epoch + (i - 4) * 86_400,
      version: i < 2 ? 'DD OS 8.2.0.0-1' : d0.version,
      alertCount: i,
      reallocated: [{ disk: '1.1', sectors: i * 3 }],
    })
    sys.history = { ...sys.history, digests: [0, 1, 2, 3].map(day) }
    const wb = XLSX.read(buildWorkbook({ ...input, systems: [sys] }, t), { type: 'array' })
    for (const n of [
      'Protection',
      'Replication detail',
      'Immutability',
      'Storage trend',
      'Network topology',
      'File age',
      'System history',
      'Enclosures',
    ]) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[n] as XLSX.WorkSheet, { header: 1 })
      expect(rows.length, n).toBeGreaterThan(1)
    }
  })
})
