import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createT } from '@/i18n'
import { minimalSystem, richSystem } from '@/test/deck'
import type { DeckInput } from '@/types/deck'
import { planAnnex } from '../annex'
import { buildWorkbook } from './build'

const TABS = [
  'Systems',
  'Alerts',
  'Disks',
  'Enclosures',
  'Ports',
  'Licenses',
  'MTrees',
  'Capacity history',
  'Performance',
  'Replication',
  'Certificates',
  'Attention',
  'Failed files',
]
const input = (systems: DeckInput['systems']): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'X',
  lang: 'en',
  annex: true,
  now: new Date('2026-12-11T12:00:00'),
})
const aoa = (wb: XLSX.WorkBook, n: string) =>
  XLSX.utils.sheet_to_json<string[]>(wb.Sheets[n] as XLSX.WorkSheet, { header: 1, blankrows: true })

describe('buildWorkbook', () => {
  const rich = richSystem()
  const read = (sys: DeckInput['systems'], lang: 'en' | 'fr' = 'en') =>
    XLSX.read(buildWorkbook(input(sys), createT(lang)), { type: 'array' })

  it('returns a real Uint8Array', () => {
    expect(buildWorkbook(input([rich]), createT('en'))).toBeInstanceOf(Uint8Array)
  })

  it('has the 13 fixed tabs first, valid unique names', () => {
    const wb = read([rich, minimalSystem()])
    expect(wb.SheetNames.slice(0, 13)).toEqual(TABS)
    expect(wb.SheetNames.every((n) => n.length <= 31)).toBe(true)
    expect(new Set(wb.SheetNames).size).toBe(wb.SheetNames.length)
  })

  it('lists every disk and translates headers', () => {
    for (const lang of ['en', 'fr'] as const) {
      const rows = aoa(read([rich], lang), 'Disks')
      expect(rows.length).toBe(rich.analysis.facts.disks.length + 1)
      expect(rows[0]?.[0]).toBe(createT(lang)('xlsx.system'))
      expect(rows[0]?.[0]).not.toBe('xlsx.system')
    }
  })

  it('per-system tabs tell same-hostname systems apart by serial', () => {
    const other = { ...rich, history: { ...rich.history, serial: 'OTHER-SERIAL' } }
    const rows = aoa(read([rich, other]), 'Disks')
    expect(rows[0]?.slice(0, 2)).toEqual(['System', 'System serial'])
    expect(new Set(rows.slice(1).map((r) => r[0])).size).toBe(1)
    expect(new Set(rows.slice(1).map((r) => r[1]))).toEqual(
      new Set([rich.history.serial, 'OTHER-SERIAL']),
    )
  })

  it('MTrees tab carries the 7-day factor', () => {
    const rows = aoa(read([rich]), 'MTrees')
    expect(rows[0]).toContain(createT('en')('xlsx.factor7d'))
    const i = rows[0]?.indexOf(createT('en')('xlsx.factor7d')) ?? -1
    const m = rich.analysis.facts.mtrees.find((x) => x.comp7d?.totalFactor !== undefined)
    expect(rows.some((r) => r[i] === m?.comp7d?.totalFactor)).toBe(true)
  })

  it('Systems tab carries uptime, total factor and status', () => {
    const t = createT('en')
    const rows = aoa(read([rich]), 'Systems')
    for (const k of ['uptime', 'totalFactor', 'status']) expect(rows[0]).toContain(t(`xlsx.${k}`))
    const col = (k: string) => rows[1]?.[rows[0]?.indexOf(t(`xlsx.${k}`)) ?? -1]
    expect(col('uptime')).toBe(rich.history.latest.identity.uptime)
    expect(col('totalFactor')).toBe(rich.analysis.facts.compression?.totalFactor)
    expect(['ok', 'orange', 'red']).toContain(col('status'))
  })

  it('Failed files tab lists every failed file', () => {
    const failedFiles = Array.from({ length: 10 }, (_, i) => ({
      file: `bad${i}.txt`,
      reason: 'not-asup' as const,
    }))
    const wb = XLSX.read(buildWorkbook({ ...input([rich]), failedFiles }, createT('en')), {
      type: 'array',
    })
    const rows = aoa(wb, 'Failed files')
    expect(rows).toHaveLength(11)
    expect(rows[10]).toEqual(['bad9.txt', 'not-asup'])
  })

  it('writes non-fitting annex sections as raw tabs', () => {
    const wb = read([rich])
    for (const e of planAnnex(rich.history.latest, 0).filter((x) => !x.fits)) {
      expect(aoa(wb, e.sheet ?? '').length).toBe(e.lines.length)
    }
  })
})
