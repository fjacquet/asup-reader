import { parseFifer, tbToGiB } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { FIFER_DEFAULT, fiferBytes } from '@/test/fifer'
import type { Sheets } from '@/types/fifer'
import {
  extractAvailability,
  extractCapacity,
  extractCompression,
  extractConsumptionWeekly,
  extractLicenses,
} from './capacity'

const load = (over: Partial<Sheets> = {}) => parseFifer('f.xlsx', fiferBytes(over))
const e = load()

describe('fifer capacity', () => {
  it('derives avail and used% from size and used', () => {
    const c = extractCapacity(e)
    expect(c?.sizeGiB).toBeCloseTo(931322.57, 1)
    expect(c?.usedGiB).toBeCloseTo(465661.29, 1)
    expect(c?.availGiB).toBe((c?.sizeGiB ?? 0) - (c?.usedGiB ?? 0))
    expect(c?.usedPct).toBe(50)
    expect(c?.cleanableGiB).toBeCloseTo(tbToGiB(10), 3)
    expect(c?.preCompGiB).toBeCloseTo(tbToGiB(50000), 3)
  })

  it('reads compression windows', () => {
    const c = extractCompression(e)
    expect(c?.totalFactor).toBe(100)
    expect(c?.last24h).toEqual({
      preCompGiB: tbToGiB(1000),
      postCompGiB: tbToGiB(10),
      globalFactor: 50,
      localFactor: 2,
      totalFactor: 100,
    })
    expect(c?.last7d?.preCompGiB).toBeCloseTo(tbToGiB(7000), 3)
  })

  it('reads availability as percentages', () => {
    const a = extractAvailability(e)
    expect(a?.systemPct).toBeCloseTo(99.966, 6)
    expect(a?.systemExclControlledPct).toBeCloseTo(99.977, 6)
    expect(a?.fsPct).toBeCloseTo(99.955, 6)
    expect(a?.fsExclControlledPct).toBeCloseTo(99.966, 6)
    expect(a?.since).toBeUndefined()
  })

  it('reads weekly consumption and skips bad rows', () => {
    const w = extractConsumptionWeekly(e)
    expect(w).toHaveLength(3)
    expect(w[0]).toEqual({
      date: '2026-11-23',
      availableGiB: tbToGiB(510),
      consumedGiB: tbToGiB(490),
      dataGiB: tbToGiB(480),
      replGiB: tbToGiB(5),
      ovhdGiB: tbToGiB(5),
      cleanedGiB: tbToGiB(1),
    })
    const dash = FIFER_DEFAULT['Active Tier Dashboard'] ?? []
    const bad = dash.map((r, i) => (i === 2 ? r.map((c, j) => (j === 11 ? 'x' : c)) : r))
    expect(extractConsumptionWeekly(load({ 'Active Tier Dashboard': bad }))).toHaveLength(2)
  })

  it('reads licenses', () => {
    const l = extractLicenses(e)
    expect(l?.activeTierTiB).toBe(1222.36)
    expect(l?.entries).toContainEqual({
      feature: 'CAPACITY-ACTIVE',
      capacity: '1222.36 TiB',
      type: 'permanent',
      state: 'active',
      expiration: 'n/a',
    })
    expect(l?.entries).toContainEqual({
      feature: 'REPLICATION',
      capacity: '1',
      type: 'permanent',
      state: 'active',
      expiration: 'n/a',
    })
  })

  it('leaves the license capacity empty when the cell is blank', () => {
    const [header = [], row = []] = FIFER_DEFAULT['Capacity Licenses'] ?? []
    const at = header.indexOf('Usable Capacity (TiB)')
    const blank = row.map((c, j) => (j === at ? '' : c))
    const l = extractLicenses(load({ 'Capacity Licenses': [header, blank] }))
    expect(l?.entries[0]?.capacity).toBe('')
  })

  it('returns undefined when sheets are missing', () => {
    const m = load({ 'Active Tier Detail': [] })
    expect(extractCapacity(m)).toBeUndefined()
    expect(extractCompression(m)).toBeUndefined()
    const noCap = extractLicenses(load({ 'Capacity Licenses': [] }))
    expect(noCap?.activeTierTiB).toBeUndefined()
    expect(noCap?.entries.map((x) => x.feature)).toEqual(['REPLICATION'])
    expect(
      extractLicenses(load({ 'Capacity Licenses': [], 'Feature Licenses': [] })),
    ).toBeUndefined()
  })
})
