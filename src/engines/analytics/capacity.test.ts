import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import type { CapacityPoint, ConsumptionPoint } from '@/types/facts'
import { buildCapacitySeries, compressionTrend, projectCapacity } from './capacity'

const cp = (date: string, availableGiB: number): ConsumptionPoint => ({
  date,
  availableGiB,
  consumedGiB: 0,
  dataGiB: 0,
  replGiB: 0,
  ovhdGiB: 0,
  cleanedGiB: 0,
})
const ser = (...a: number[]): CapacityPoint[] =>
  a.map((availableGiB, i) => ({ date: `2026-01-0${i + 1}`, availableGiB }))

describe('buildCapacitySeries', () => {
  it('merges by date, later input wins', () => {
    const out = buildCapacitySeries([
      { weekly: [], daily: [cp('2026-01-01', 500), cp('2026-01-02', 490)] },
      { weekly: [], daily: [cp('2026-01-02', 491), cp('2026-01-03', 480)] },
    ])
    expect(out).toEqual([
      { date: '2026-01-01', availableGiB: 500 },
      { date: '2026-01-02', availableGiB: 491 },
      { date: '2026-01-03', availableGiB: 480 },
    ])
  })
})

describe('projectCapacity', () => {
  it('fits a line and projects thresholds', () => {
    expect(projectCapacity(ser(500, 490, 480), 1000)).toEqual({
      sizeGiB: 1000,
      points: 3,
      fromDate: '2026-01-01',
      toDate: '2026-01-03',
      slopeGiBPerDay: 10,
      date80: '2026-01-31',
      date90: '2026-02-10',
      dateFull: '2026-02-20',
    })
  })
  it('needs 3 points', () => {
    expect(projectCapacity(ser(500, 490), 1000)).toBeUndefined()
  })
  it('flat or declining usage has no dates', () => {
    const p = projectCapacity(ser(500, 500, 500), 1000)
    expect(p?.slopeGiBPerDay).toBe(0)
    expect(p?.date80).toBeUndefined()
    expect(projectCapacity(ser(480, 490, 500), 1000)?.dateFull).toBeUndefined()
  })
  it('cleaning dip stays finite', () => {
    const text = readFileSync(new URL('../../test/fixtures/asup-rich.txt', import.meta.url), 'utf8')
    const rows =
      text
        .split('--- daily consumption ---')[1]
        ?.split('\n')
        .filter((l) => /^\d{4}\/\d\d\/\d\d /.test(l))
        .map((l) => l.trim().split(/\s+/)) ?? []
    const daily = rows.map((r) => cp((r[0] ?? '').replaceAll('/', '-'), Number(r[2])))
    const p = projectCapacity(buildCapacitySeries([{ weekly: [], daily }]), 1214477.6)
    expect(p?.points).toBe(13)
    for (const v of Object.values(p ?? {})) {
      if (typeof v === 'number') expect(Number.isFinite(v)).toBe(true)
    }
  })
})

describe('compressionTrend', () => {
  it('drops undefined and sorts', () => {
    expect(
      compressionTrend([
        { date: '2026-02-01', totalFactor: 90 },
        { date: '2026-01-01' },
        { date: '2026-01-15', totalFactor: 80 },
      ]),
    ).toEqual([
      { date: '2026-01-15', totalFactor: 80 },
      { date: '2026-02-01', totalFactor: 90 },
    ])
  })
  it('dedupes by date, last wins', () => {
    expect(
      compressionTrend([
        { date: '2026-01-01', totalFactor: 1 },
        { date: '2026-01-01', totalFactor: 2 },
      ]),
    ).toEqual([{ date: '2026-01-01', totalFactor: 2 }])
  })
})
