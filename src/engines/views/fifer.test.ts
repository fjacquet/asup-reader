import { analyzeFifer } from '@engines/analyzeFifer'
import { parseFifer } from '@engines/parser/fifer'
import { describe, expect, it } from 'vitest'
import { testCtx } from '../../test/deck'
import { fiferBytes, fiferSystem } from '../../test/fifer'
import { cveView, fiferView } from './fifer'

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
  it('has 6 tiles, scores primary', () => {
    expect(v.id).toBe('s0-fifer')
    expect(v.tiles).toHaveLength(6)
    expect(v.tiles.slice(0, 4).map((t) => [t.value, t.tone])).toEqual([
      ['0.20', 'primary'],
      ['0.55', 'primary'],
      ['0.75', 'primary'],
      [ctx.fmt.num(0.585, 2), 'primary'],
    ])
    expect(v.tiles[4]).toMatchObject({ value: '1', tone: 'red' })
  })
  it('orders concerns by severity with tones', () => {
    expect(v.tables[0]?.rows.map((r) => r[2])).toEqual(['High', 'Medium', 'Low'])
    expect(v.tables[0]?.tones).toEqual(['red', 'orange', undefined])
    expect(v.tables[0]?.sheet).toBe('Concerns')
  })
  it('draws the trend and the lifecycle', () => {
    expect(v.charts[0]?.kind).toBe('line')
    expect(v.facts.map((f) => f.value)).toContain(ctx.fmt.date('2030-06-30'))
  })
  it('states nothing red or orange without data', () => {
    const e = fiferView(empty, ctx, 0)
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
