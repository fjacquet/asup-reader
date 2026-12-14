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
const ser = (...used: number[]): CapacityPoint[] =>
  used.map((usedGiB, i) => ({
    date: `2026-01-0${i + 1}`,
    usedGiB,
    sizeGiB: 1000,
    exact: true,
  }))
const day = (n: number) => new Date(Date.UTC(2026, 0, 1 + n)).toISOString().slice(0, 10)

describe('buildCapacitySeries', () => {
  it('merges by date, backfill uses the first snapshot size, exact wins', () => {
    const out = buildCapacitySeries([
      {
        weekly: [],
        daily: [cp('2026-01-01', 500), cp('2026-01-02', 490)],
        usage: { date: '2026-01-02', usedGiB: 520, sizeGiB: 1000 },
      },
      { weekly: [], daily: [cp('2026-01-02', 491), cp('2026-01-03', 480)] },
    ])
    expect(out).toEqual([
      { date: '2026-01-01', usedGiB: 500, sizeGiB: 1000, exact: false },
      { date: '2026-01-02', usedGiB: 520, sizeGiB: 1000, exact: true },
      { date: '2026-01-03', usedGiB: 520, sizeGiB: 1000, exact: false },
    ])
  })
})

describe('buildCapacitySeries after an expansion', () => {
  it('backfill rows use the size of the snapshot that supplied them', () => {
    const out = buildCapacitySeries([
      { weekly: [], daily: [], usage: { date: '2026-01-01', usedGiB: 500, sizeGiB: 1000 } },
      {
        weekly: [],
        daily: [cp('2026-01-09', 1400), cp('2026-01-10', 1390)],
        usage: { date: '2026-01-10', usedGiB: 610, sizeGiB: 2000 },
      },
    ])
    expect(out.find((p) => p.date === '2026-01-09')).toEqual({
      date: '2026-01-09',
      usedGiB: 600,
      sizeGiB: 2000,
      exact: false,
    })
  })
})

describe('projectCapacity', () => {
  it('fits a line and projects thresholds', () => {
    expect(projectCapacity(ser(500, 510, 520), 1000)).toEqual({
      sizeGiB: 1000,
      points: 3,
      fromDate: '2026-01-01',
      toDate: '2026-01-03',
      slopeGiBPerDay: 10,
      date80: '2026-01-31',
      date90: '2026-02-10',
      dateFull: '2026-02-20',
      expansions: [],
      windowDays: 90,
    })
  })
  it('fewer than 3 exact falls back to backfill', () => {
    const mixed = ser(500, 510, 520, 530).map((p, i) => ({ ...p, exact: i > 2 }))
    const p = projectCapacity(mixed, 1000)
    expect(p?.points).toBe(4)
    expect(p?.slopeGiBPerDay).toBe(10)
    expect(p?.expansions).toEqual([])
  })
  it('fewer than 3 points in total gives undefined', () => {
    expect(projectCapacity(ser(500, 510), 1000)).toBeUndefined()
  })
  it('flat or declining usage has no dates', () => {
    const p = projectCapacity(ser(500, 500, 500), 1000)
    expect(p?.slopeGiBPerDay).toBe(0)
    expect(p?.date80).toBeUndefined()
    expect(projectCapacity(ser(520, 510, 500), 1000)?.dateFull).toBeUndefined()
  })
  it('positive slope across an expansion', () => {
    const series: CapacityPoint[] = Array.from({ length: 10 }, (_, i) => ({
      date: day(i * 5),
      usedGiB: 700_000 + i * 6_000,
      sizeGiB: i < 5 ? 1_037_000 : 1_217_000,
      exact: true,
    }))
    const p = projectCapacity(series, 1_217_000)
    expect(p?.slopeGiBPerDay).toBeGreaterThan(0)
    expect(p?.expansions).toEqual([{ date: day(25), fromGiB: 1_037_000, toGiB: 1_217_000 }])
  })
  it('window never crosses the last expansion', () => {
    const series: CapacityPoint[] = Array.from({ length: 10 }, (_, i) => ({
      date: day(i * 5),
      usedGiB: 700_000 + i * 6_000,
      sizeGiB: i < 5 ? 1_037_000 : 1_217_000,
      exact: true,
    }))
    const p = projectCapacity(series, 1_217_000)
    expect(p?.fromDate && p.fromDate >= day(25)).toBe(true)
    expect(p?.points).toBe(5)
  })
  it('backfill points are excluded from the regression', () => {
    const exact = ser(500, 510, 520)
    const backfill: CapacityPoint = {
      date: '2025-12-01',
      usedGiB: 9_999,
      sizeGiB: 1000,
      exact: false,
    }
    const p = projectCapacity([backfill, ...exact], 1000)
    expect(p?.points).toBe(3)
    expect(p?.slopeGiBPerDay).toBe(10)
  })
  it('size step under expansionMinPct is not an expansion', () => {
    const s = ser(500, 510, 520).map((p, i) => ({ ...p, sizeGiB: 1000 + i }))
    const p = projectCapacity(s, 1002)
    expect(p?.expansions).toEqual([])
    expect(p?.points).toBe(3)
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
    const series = buildCapacitySeries([
      { weekly: [], daily, usage: { date: '2026-12-01', usedGiB: 650000, sizeGiB: 1214477.6 } },
    ])
    expect(series.length).toBeGreaterThanOrEqual(13)
    const exact = series.map((p, i) => ({ ...p, exact: i % 2 === 0 || p.exact }))
    const p = projectCapacity(exact, 1214477.6)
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
