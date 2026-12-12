import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { DeckInput } from '@/types/deck'
import { richSystem } from '../../test/deck'
import { fiferSystem } from '../../test/fifer'
import { buildViews } from './build'
import { applyNotProvided } from './notProvided'

const t = createT('fr')
const input = (sys: DeckInput['systems'][number]): DeckInput => ({
  systems: [sys],
  failedFiles: [],
  customer: 'ACME',
  lang: 'fr',
  annex: false,
  now: new Date('2026-12-11T12:00:00'),
})
const fifer = buildViews(input(fiferSystem()), t)
const of = (kind: string) => fifer.find((v) => v.kind === kind)

describe('applyNotProvided', () => {
  it.each(['perf', 'diskPerf', 'errors'])('%s is one unknown tile', (k) => {
    const v = of(k)
    expect(v?.tiles).toHaveLength(1)
    expect(v?.tiles[0]).toMatchObject({ tone: 'unknown', value: 'Non fourni par cet export' })
    expect(v?.tables).toEqual([])
    expect(v?.charts).toEqual([])
  })
  it('hardware keeps ports, drops enclosures', () => {
    const v = of('hardware')
    expect(v?.tiles[0]?.tone).toBe('unknown')
    expect(v?.tables.some((x) => x.sheet === 'Enclosures')).toBe(false)
    expect(v?.tables.some((x) => x.sheet === 'Ports')).toBe(true)
  })
  it('never claims ok on disk/perf/alert views', () => {
    for (const k of ['perf', 'diskPerf', 'errors', 'hardware'])
      expect(of(k)?.tiles.some((x) => x.tone === 'ok')).toBe(false)
  })
  it('summary states no ok tile for disks, perf, alerts', () => {
    const s = of('summary')
    const bad = s?.tiles.filter((x) => x.tone === 'ok' && /alert|hardware|disk|perf/i.test(x.label))
    expect(bad).toEqual([])
  })
  it('is identity for an ASUP system', () => {
    const sys = richSystem()
    for (const v of buildViews(input(sys), t)) expect(applyNotProvided(v, sys, t)).toBe(v)
  })
})
