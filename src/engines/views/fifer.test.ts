import { analyzeFifer } from '@engines/analyzeFifer'
import { parseFifer } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { testCtx } from '../../test/deck'
import { fiferBytes, fiferSystem } from '../../test/fifer'
import { concernsView, cveView, fiferView } from './fifer'

const ctx = testCtx('en')
const empty = analyzeFifer(
  parseFifer(
    'e.xlsx',
    fiferBytes({
      Concerns: [['Category', 'Focus Area', 'Severity', 'Deduction', 'Concern', 'Details']],
      'PPDD CVEs': [['CVE', 'CVSS', 'Severity', 'Published', 'Summary', 'URL']],
    }),
  ),
  new Date('2026-12-11T12:00:00'),
)

describe('fiferView', () => {
  const v = fiferView(fiferSystem(), ctx, 0)
  it('has 4 score tiles, all primary, and no concerns table', () => {
    expect(v.id).toBe('s0-fifer')
    expect(v.tiles.map((t) => [t.value, t.tone])).toEqual([
      ['0.20', 'primary'],
      ['0.55', 'primary'],
      ['0.75', 'primary'],
      [ctx.fmt.num(0.585, 2), 'primary'],
    ])
    expect(v.tables).toHaveLength(0)
  })
  it('draws the trend and the lifecycle', () => {
    expect(v.charts[0]?.kind).toBe('line')
    expect(v.facts.map((f) => f.value)).toContain(ctx.fmt.date('2030-06-30'))
  })
  it('trend follows the units: TB in, TB out when decimal', () => {
    const sys = fiferSystem()
    const f = sys.fifer
    if (!f) throw new Error('fifer expected')
    const trend = [
      { date: '2026-01-01', usedTB: 500, sizeTB: 800 },
      { date: '2026-02-01', usedTB: 500, sizeTB: 800 },
    ]
    const s = { ...sys, fifer: { ...f, trend } }
    const line = (c: ReturnType<typeof testCtx>) => {
      const ch = fiferView(s, c, 0).charts[0]
      if (ch?.kind !== 'line') throw new Error('line chart expected')
      return ch
    }
    const dec = line(testCtx('en', 'decimal'))
    expect(dec.series[0]?.values[0]).toBeCloseTo(500, 9)
    expect(dec.axis).toBe('TB')
    const bin = line(testCtx('en', 'binary'))
    expect(bin.series[0]?.values[0]).toBeCloseTo(500e12 / 2 ** 40, 9)
    expect(bin.axis).toBe('TiB')
  })
  it('states nothing red or orange without data', () => {
    expect(fiferView(empty, ctx, 0).tiles.every((t) => t.tone === 'primary')).toBe(true)
  })
})

describe('concernsView', () => {
  const v = concernsView(fiferSystem(), ctx, 0)
  it('counts concerns in tiles with tones', () => {
    expect(v.id).toBe('s0-concerns')
    expect(v.tiles.map((t) => [t.value, t.tone])).toEqual([
      ['3', 'primary'],
      ['1', 'red'],
      ['1', 'orange'],
    ])
  })
  it('orders concerns by severity with tones', () => {
    expect(v.tables[0]?.rows.map((r) => r[2])).toEqual(['High', 'Medium', 'Low'])
    expect(v.tables[0]?.tones).toEqual(['red', 'orange', 'accent'])
    expect(v.tables[0]?.sheet).toBe('Concerns')
  })
  it('states nothing red or orange without data', () => {
    const e = concernsView(empty, ctx, 0)
    expect(e.tiles.every((t) => t.tone === 'primary')).toBe(true)
    expect(e.tables[0]?.rows).toHaveLength(0)
  })
})

describe('cveView', () => {
  const v = cveView(fiferSystem(), ctx, 0)
  it('sorts by CVSS and splits by severity', () => {
    expect(v.tables[0]?.rows[0]?.[0]).toBe('CVE-2026-0001')
    expect(v.tables[0]?.sheet).toBe('CVEs')
    const c = v.charts[0]
    expect(c?.kind === 'doughnut' && c.slices.map((s) => s.tone)).toEqual([
      'red',
      'orange',
      'accent',
    ])
    expect(v.notes).toHaveLength(1)
  })
  it('is empty without CVEs', () => {
    const e = cveView(empty, ctx, 0)
    expect(e.charts).toHaveLength(0)
    expect(e.tables[0]?.rows).toHaveLength(0)
    expect(e.tiles.every((t) => t.tone === 'primary')).toBe(true)
  })
})
