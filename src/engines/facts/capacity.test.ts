import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import {
  extractAvailability,
  extractCapacity,
  extractCompression,
  extractConsumption,
  extractLicenses,
} from './capacity'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))
const rich = load('asup-rich.txt')
const minimal = load('asup-minimal.txt')

describe('capacity facts (rich)', () => {
  it('capacity', () => {
    expect(extractCapacity(rich)).toEqual({
      sizeGiB: 1214477.6,
      usedGiB: 698443.8,
      availGiB: 516033.9,
      usedPct: 58,
      cleanableGiB: 15270.3,
      preCompGiB: 73565256,
    })
  })
  it('compression', () => {
    const c = extractCompression(rich)
    expect(c).toMatchObject({
      preCompGiB: 73565255.9,
      postCompGiB: 698443.8,
      totalFactor: 105.3,
      reductionPct: 99.1,
    })
    expect(c?.last24h).toEqual({
      preCompGiB: 1016839.1,
      postCompGiB: 6823.6,
      globalFactor: 72.5,
      localFactor: 2.1,
      totalFactor: 149,
    })
    expect(c?.last7d).toBeUndefined()
  })
  it('availability', () => {
    expect(extractAvailability(rich)).toEqual({
      since: 'Aug 06 13:14:04 CEST 2024',
      systemPct: 99.966,
      systemExclControlledPct: 100,
      fsPct: 99.955,
      fsExclControlledPct: 99.994,
    })
  })
  it('weekly consumption', () => {
    const w = extractConsumption(rich, 'weekly')
    expect(w).toHaveLength(13)
    expect(w[0]).toEqual({
      date: '2026-09-11',
      availableGiB: 538915,
      consumedGiB: 22377,
      dataGiB: 9537,
      replGiB: 87939,
      ovhdGiB: 3888,
      cleanedGiB: 78987,
    })
    expect(w.at(-1)).toMatchObject({ date: '2026-12-04', ovhdGiB: -96159 })
  })
  it('daily consumption with overflowing cells', () => {
    const d = extractConsumption(rich, 'daily')
    expect(d).toHaveLength(13)
    expect(d.find((p) => p.date === '2026-12-02')).toMatchObject({
      consumedGiB: -90244,
      ovhdGiB: 15120039,
      cleanedGiB: 15219421,
    })
  })
  it('licenses', () => {
    const l = extractLicenses(rich)
    expect(l?.activeTierTiB).toBe(1222.36)
    expect(l?.entries).toHaveLength(2)
    expect(l?.entries[0]).toMatchObject({ feature: 'CAPACITY-ACTIVE', capacity: '1222.36 TiB' })
  })
})

describe('capacity facts (minimal)', () => {
  it('absent subsections', () => {
    expect(extractCompression(minimal)).toBeUndefined()
    expect(extractAvailability(minimal)).toBeUndefined()
    expect(extractLicenses(minimal)).toBeUndefined()
    expect(extractConsumption(minimal, 'daily')).toEqual([])
    expect(extractConsumption(minimal, 'weekly')).toEqual([])
    expect(extractCapacity(minimal)?.usedPct).toBe(65)
  })
})
