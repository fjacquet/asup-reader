import { projectCapacity } from '@engines/analytics/capacity'
import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, testCtx } from '@/test/deck'
import type { CapacityPoint } from '@/types/facts'
import { capacityNowView, capacityTrendView, diskPerfView, perfView } from './capacity'

const ctx = testCtx()
const builders = [capacityNowView, capacityTrendView, perfView, diskPerfView]
/** Rich fixture plus a synthetic exact history (with one expansion) so a projection exists. */
const projected = () => {
  const sys = richSystem()
  const capacitySeries: CapacityPoint[] = Array.from({ length: 6 }, (_, i) => ({
    date: `2026-11-${String(10 + i * 3).padStart(2, '0')}`,
    usedGiB: 600_000 + i * 900,
    sizeGiB: i < 2 ? 1_000_000 : 1_214_477.6,
    exact: true,
  }))
  const projection = projectCapacity(capacitySeries, 1_214_477.6)
  return { ...sys, analysis: { ...sys.analysis, capacitySeries, projection } }
}
const dump = (v: unknown) => JSON.stringify(v)

describe('capacity views', () => {
  for (const [name, sys] of [
    ['rich', richSystem()],
    ['minimal', minimalSystem()],
  ] as const)
    it(`${name}: no undefined/NaN text, host in title`, () => {
      for (const b of builders) {
        const v = b(sys, ctx, 0)
        expect(dump(v)).not.toMatch(/undefined|NaN/)
        expect(v.title).toContain(sys.history.latest.identity.hostname)
      }
    })

  it('capacity now: doughnut used/cleanable/free, used tone shared with the fact', () => {
    const v = capacityNowView(richSystem(), ctx, 0)
    const c = v.charts[0]
    expect(c?.kind).toBe('doughnut')
    if (c?.kind !== 'doughnut') return
    expect(c.percent).toBe(true)
    expect(c.slices.map((s) => s.tone).slice(1)).toEqual(['orange', 'muted'])
    expect(v.facts[1]?.tone).toBe(c.slices[0]?.tone)
  })

  it('capacity now: unknown, never green, on the minimal fixture', () => {
    const sys = minimalSystem()
    const facts = { ...sys.analysis.facts, capacity: undefined }
    const v = capacityNowView({ ...sys, analysis: { ...sys.analysis, facts } }, ctx, 0)
    expect(v.charts).toHaveLength(0)
    expect(v.facts[1]?.tone).toBe('unknown')
  })

  it('trend: accent used series + dashed orange/red references', () => {
    const v = capacityTrendView(projected(), ctx, 0)
    const c = v.charts[0]
    if (c?.kind !== 'line') throw new Error('line chart expected')
    expect(c.series.map((s) => [s.tone, !!s.dashed])).toEqual([
      ['accent', false],
      ['muted', true],
      ['orange', true],
      ['red', true],
    ])
    expect(v.notes[0]).toContain('Capacity history')
    expect(v.notes).toHaveLength(2) // one expansion note
    expect(v.notes[1]).toContain('2026-11-16')
    expect(v.text[0]).toContain('last 90 days')
  })

  it('trend: values and axis follow the units', () => {
    const sys = projected()
    const first = sys.analysis.capacitySeries[0]?.usedGiB ?? 0
    const dec = capacityTrendView(sys, testCtx('en', 'decimal'), 0).charts[0]
    if (dec?.kind !== 'line') throw new Error('line chart expected')
    expect(dec.series[0]?.values[0]).toBeCloseTo((first * 2 ** 30) / 1e12, 9)
    expect(dec.axis).toContain('TB')
    const fr = capacityTrendView(sys, testCtx('fr', 'decimal'), 0).charts[0]
    expect(fr?.kind === 'line' && fr.axis).toContain('To')
    const bin = capacityTrendView(sys, ctx, 0).charts[0]
    expect(bin?.kind === 'line' && bin.axis).toContain('TiB')
  })

  it('trend: growth rate follows the units', () => {
    const sys = projected()
    const slope = sys.analysis.projection?.slopeGiBPerDay ?? 0
    const text = (lang: 'fr' | 'en', u: 'binary' | 'decimal') =>
      capacityTrendView(sys, testCtx(lang, u), 0).text.join('\n')
    expect(text('fr', 'binary')).toContain('Gio/jour')
    const dec = text('fr', 'decimal')
    expect(dec).toContain('Go/jour')
    expect(dec).not.toContain('Gio')
    expect(dec).toContain(String(Math.round(((slope * 2 ** 30) / 1e9) * 10) / 10).replace('.', ','))
  })

  it('trend: insufficient history without a projection', () => {
    const sys = richSystem()
    const v = capacityTrendView(
      { ...sys, analysis: { ...sys.analysis, projection: undefined } },
      ctx,
      0,
    )
    expect(v.text[0]).toContain('Insufficient history')
    expect(v.title).toContain('not enough history')
  })

  it('trend without history has no chart', () => {
    const sys = minimalSystem()
    const v = capacityTrendView(
      { ...sys, analysis: { ...sys.analysis, capacitySeries: [] } },
      ctx,
      0,
    )
    expect(v.charts).toHaveLength(0)
    expect(dump(v)).not.toContain('NaN')
  })

  it('trend without a size has no chart', () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, capacity: undefined }
    const analysis = { ...sys.analysis, facts, projection: undefined }
    const v = capacityTrendView({ ...sys, analysis }, ctx, 0)
    expect(sys.analysis.capacitySeries.length).toBeGreaterThan(0)
    expect(v.charts).toHaveLength(0)
    expect(dump(v)).not.toMatch(/undefined|NaN/)
  })

  it('perf: 2 line charts, short MM-DD HH:mm labels, peak/average table', () => {
    const v = perfView(richSystem(), ctx, 0)
    expect(v.charts).toHaveLength(2)
    for (const c of v.charts) {
      if (c.kind !== 'line') throw new Error('line expected')
      for (const l of c.categories) expect(l).not.toMatch(/T\d|\d{4}/)
    }
    expect(v.tables[0]?.rows).toHaveLength(3)
  })

  it('perf without data says so in a text line', () => {
    const v = perfView(minimalSystem(), ctx, 0)
    expect(v.charts).toHaveLength(0)
    expect(v.text).toEqual(['No performance data available'])
  })

  it('disk perf: worst first, undefined latency last, top 12, sheet Disks', () => {
    const sys = richSystem()
    const disk = (id: string, latencyMs?: number) => ({ id, latencyMs })
    const disks = [
      disk('NOLAT'),
      disk('LOW', 1),
      disk('SLOW', 9),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => disk(`D${n}`, 2 + n / 100)),
    ]
    const facts = { ...sys.analysis.facts, disks }
    const v = diskPerfView({ ...sys, analysis: { ...sys.analysis, facts } }, ctx, 0)
    const c = v.charts[0]
    if (c?.kind !== 'bar') throw new Error('bar expected')
    expect(c.categories).toHaveLength(12)
    expect(c.categories[0]).toBe('SLOW')
    const vals = c.series[0]?.values ?? []
    expect(vals).toEqual([...vals].sort((a, b) => b - a))
    expect(v.tables[0]?.rows).toHaveLength(15)
    expect(v.tables[0]?.rows.at(-1)?.[0]).toBe('NOLAT')
    expect(v.tables[0]?.sheet).toBe('Disks')
  })
})
