import { THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { SnapshotDigest } from '@/types/asup'
import { LANGS, type SystemDeckData } from '@/types/deck'
import type { Enclosure } from '@/types/facts'
import { minimalSystem, testCtx } from '../../test/deck'
import { DETAIL_KEYS } from './keys'
import { enclosureView, networkTopologyView, storageTrendView } from './storage'
import type { Chart } from './types'

const ctx = testCtx()
const { t } = ctx
const withFacts = (facts: object, digests?: SnapshotDigest[]): SystemDeckData => {
  const sys = minimalSystem()
  return {
    ...sys,
    history: { ...sys.history, digests: digests ?? sys.history.digests },
    analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, ...facts } },
  }
}
const base = minimalSystem().history.digests[0] as SnapshotDigest
const dg = (epoch: number, reallocated: SnapshotDigest['reallocated']): SnapshotDigest => ({
  ...base,
  epoch,
  date: `2026-06-${String(epoch).padStart(2, '0')}`,
  reallocated,
})
const lights = (c: Chart | undefined) => c as Extract<Chart, { kind: 'lights' }>
const line = (c: Chart | undefined) => c as Extract<Chart, { kind: 'line' }>
const enc = (o: Partial<Enclosure>): Enclosure => ({
  id: '1',
  model: 'ES30',
  serial: 'S1',
  state: 'OK',
  capacity: '1 TiB',
  ...o,
})

describe('keys', () => {
  it('new views sit right after hardware', () => {
    const i = DETAIL_KEYS.indexOf('hardware')
    expect(DETAIL_KEYS.slice(i, i + 4)).toEqual([
      'hardware',
      'storageTrend',
      'enclosure',
      'networkTopology',
    ])
  })
})

describe('storageTrendView', () => {
  it('keeps the 5 worst disks by latest sectors, ties in original order', () => {
    const disks = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    const sectors = [1, 9, 5, 5, 5, 5, 0]
    const rows = (k: number) => disks.map((disk, j) => ({ disk, sectors: (sectors[j] ?? 0) + k }))
    const v = storageTrendView(withFacts({}, [dg(1, rows(0)), dg(2, rows(1))]), ctx, 0)
    const names = line(v.charts[0]).series.map((s) => s.name)
    expect(names).toEqual(['b', 'c', 'd', 'e', 'f'])
  })
  it('a single-point disk is not drawn as a line and claims no trend', () => {
    const v = storageTrendView(
      withFacts({}, [
        dg(1, [{ disk: 'a', sectors: 3 }]),
        dg(2, [
          { disk: 'a', sectors: 4 },
          { disk: 'z', sectors: 50 },
        ]),
      ]),
      ctx,
      0,
    )
    expect(line(v.charts[0]).series.map((s) => s.name)).toEqual(['a'])
    expect(v.notes).toEqual([t('storage.trend.single', { disk: 'z', sectors: 50 })])
    expect(v.tables[0]?.rows[0]).toEqual(['z', '50', '1'])
  })
  it('without reliability data: a note and no chart', () => {
    const v = storageTrendView(withFacts({}, [dg(1, [])]), ctx, 0)
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('storage.trend.none')])
  })
  it('lists failures newest first', () => {
    const f = (time: string) => ({ time, disk: 'd', encSerial: 'e', diskSerial: 's' })
    const v = storageTrendView(
      withFacts({ diskFailures: [f('2026-01-01'), f('2026-03-01')] }),
      ctx,
      0,
    )
    const tb = v.tables.find((x) => x.rows[0]?.[0] === '2026-03-01')
    expect(tb?.rows.map((r) => r[0])).toEqual(['2026-03-01', '2026-01-01'])
  })
})

describe('enclosureView', () => {
  it('undefined fans, psu, temperature, controllers and sas are unknown, never ok', () => {
    const v = enclosureView(withFacts({ enclosures: [enc({})] }), ctx, 0)
    expect(lights(v.charts[0]).rows[0]?.cells.map((c) => c.tone)).toEqual(Array(5).fill('unknown'))
  })
  it('judges known values', () => {
    const e = enc({
      fans: { ok: 3, total: 4 },
      psus: { ok: 0, total: 2 },
      maxTempC: THRESHOLDS.tempOrangeC,
      controllers: [{ name: 'A', status: 'Degraded' }],
      sasErrors: 0,
    })
    const v = enclosureView(withFacts({ enclosures: [e] }), ctx, 0)
    expect(lights(v.charts[0]).rows[0]?.cells.map((c) => c.tone)).toEqual([
      'orange',
      'red',
      'orange',
      'orange',
      'ok',
    ])
    expect(lights(v.charts[0]).sheet).toBe('Enclosures')
  })
  it('temperature boundaries come from THRESHOLDS', () => {
    const tone = (c: number) =>
      lights(enclosureView(withFacts({ enclosures: [enc({ maxTempC: c })] }), ctx, 0).charts[0])
        .rows[0]?.cells[2]?.tone
    expect(tone(THRESHOLDS.tempOrangeC - 1)).toBe('ok')
    expect(tone(THRESHOLDS.tempRedC)).toBe('red')
  })
  it('no enclosure: a note, no chart', () => {
    const v = enclosureView(withFacts({ enclosures: [] }), ctx, 0)
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('storage.enclosure.none')])
  })
})

describe('networkTopologyView', () => {
  const net = (neighbors: { port: string; sysName?: string }[]) => ({
    aggregates: [{ name: 'veth0', members: ['eth4a', 'eth4b'], mode: 'lacp' }],
    neighbors,
  })
  it('an aggregate on one switch is an orange row', () => {
    const v = networkTopologyView(
      withFacts({
        network: net([
          { port: 'eth4a', sysName: 'sw1' },
          { port: 'eth4b', sysName: 'sw1' },
        ]),
      }),
      ctx,
      0,
    )
    expect(v.tables[0]?.tones).toEqual(['orange', 'orange'])
    expect(v.tables[0]?.rows[0]?.[3]).toBe('sw1')
  })
  it('two switches or an unknown switch is not flagged', () => {
    const tones = (neighbors: { port: string; sysName?: string }[]) =>
      networkTopologyView(withFacts({ network: net(neighbors) }), ctx, 0).tables[0]?.tones
    expect(
      tones([
        { port: 'eth4a', sysName: 'sw1' },
        { port: 'eth4b', sysName: 'sw2' },
      ]),
    ).toEqual([undefined, undefined])
    expect(tones([{ port: 'eth4a', sysName: 'sw1' }, { port: 'eth4b' }])).toEqual([
      undefined,
      undefined,
    ])
  })
  it('without LLDP the table says not provided', () => {
    const v = networkTopologyView(withFacts({ network: net([]) }), ctx, 0)
    expect(v.tables[0]?.rows[0]?.[3]).toBe(t('storage.network.lldpNone'))
    expect(v.notes).toContain(t('storage.network.lldpNone'))
  })
  it('without network facts: a note only', () => {
    const v = networkTopologyView(withFacts({ network: undefined }), ctx, 0)
    expect(v.tables).toEqual([])
    expect(v.text).toEqual([t('storage.network.none')])
  })
  it('counters chart: only ports with errors; absent counters give a note', () => {
    const withPorts = (ports: object[]) =>
      networkTopologyView(withFacts({ network: net([]), ports }), ctx, 0)
    const v = withPorts([
      { name: 'eth0', rxErrors: 3 },
      { name: 'eth1', rxErrors: 0 },
    ])
    expect(v.charts).toHaveLength(1)
    expect((v.charts[0] as Extract<Chart, { kind: 'bar' }>).categories).toEqual(['eth0'])
    const none = withPorts([{ name: 'eth0' }])
    expect(none.charts).toEqual([])
    expect(none.notes).toContain(t('storage.network.countersNone'))
  })
})

describe('i18n', () => {
  it('has no English leakage in other languages', () => {
    const en = createT('en')
    const keys = ['storage.trend.none', 'storage.enclosure.none', 'storage.network.none']
    for (const lang of LANGS.filter((l) => l !== 'en'))
      for (const k of keys) expect(createT(lang)(k)).not.toBe(en(k))
  })
})
