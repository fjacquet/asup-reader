import { describe, expect, it } from 'vitest'
import type { DeckInput } from '@/types/deck'
import { minimalSystem, richSystem, testCtx } from '../../test/deck'
import { fiferSystem } from '../../test/fifer'
import { buildViews } from './build'
import { fleetView } from './fleet'
import { summaryView } from './summary'
import { themeTiles } from './themes'

const ctx = testCtx()
const { t } = ctx
const input = (n: number): DeckInput => ({
  systems: [richSystem(), minimalSystem()].slice(0, n),
  failedFiles: [],
  customer: '',
  lang: 'en',
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
})

describe('themeTiles', () => {
  it('returns the six theme tiles with their links', () => {
    const tiles = themeTiles(richSystem(), ctx, 1)
    expect(tiles.map((x) => x.label)).toEqual(
      ['capacity', 'compression', 'alerts', 'hardware', 'replication', 'security'].map((k) =>
        t(`deck.summary.tile.${k}`),
      ),
    )
    expect(tiles.map((x) => x.tone)).toMatchInlineSnapshot(`
      [
        "ok",
        "ok",
        "orange",
        "unknown",
        "unknown",
        "orange",
      ]
    `)
    expect(tiles.map((x) => x.link)).toEqual(
      ['capacityNow', 'value', 'attention', 'hardware', 'replication', 'cyber'].map(
        (k) => `s1-${k}`,
      ),
    )
  })
  describe('resilience findings reach their themes', () => {
    const withFinding = (ruleId: string, extra: object = {}) => {
      const sys = richSystem()
      const proto = sys.analysis.findings[0] as (typeof sys.analysis.findings)[number]
      return {
        ...sys,
        analysis: {
          ...sys.analysis,
          findings: [{ ...proto, ruleId, level: 'orange' as const }],
          facts: { ...sys.analysis.facts, ...extra },
        },
      }
    }
    it.each([
      ['capacity.cleaningBehind', 0],
      ['protection.unprotectedMtree', 5],
      ['immutability.none', 5],
    ])('%s colours tile %i', (rule, idx) => {
      expect(themeTiles(withFinding(rule), ctx, 0)[idx]?.tone).toBe('orange')
    })
    it('replication is not green when no lag is known', () => {
      const sys = withFinding('x.other')
      expect(sys.analysis.facts.replication.length).toBeGreaterThan(0)
      expect(themeTiles(sys, ctx, 0)[4]?.tone).toBe('unknown')
    })
    it('replication is green with a known low lag', () => {
      const sys = withFinding('x.other', {
        replicationDetail: { rows: [{ ctx: 1, date: '2026-12-10', lagHours: 1 }] },
      })
      expect(themeTiles(sys, ctx, 0)[4]?.tone).toBe('ok')
    })
  })
  it('fifer: alerts light unknown', () => {
    const alerts = themeTiles(fiferSystem(), ctx, 0)[2]
    expect(alerts?.tone).toBe('unknown')
    expect(alerts?.value).toBe(t('fifer.notProvided.value'))
  })
  it('summary light links resolve', () => {
    const views = buildViews(input(1), t)
    const ids = new Set(views.map((v) => v.id))
    const chart = views.find((v) => v.kind === 'summary')?.charts[0]
    if (chart?.kind !== 'lights') throw new Error('no lights chart')
    const links = chart.rows.flatMap((r) => r.cells.map((c) => c.link))
    expect(links).toHaveLength(6)
    for (const l of links) expect(ids.has(l ?? '')).toBe(true)
  })
  it('fleet matrix: one row per system', () => {
    const c = fleetView(input(2), ctx).charts[0]
    if (c?.kind !== 'lights') throw new Error('no lights chart')
    expect(c.rows).toHaveLength(2)
    expect(c.rows.map((r) => r.link)).toEqual(['s0-summary', 's1-summary'])
    expect(c.rows.every((r) => r.cells.length === 6 && c.cols.length === 6)).toBe(true)
  })
  it('summary has no table and at most 3 findings, red first', () => {
    const v = summaryView(richSystem(), ctx, 0)
    expect(v.tables).toEqual([])
    expect(v.text.length).toBeGreaterThan(0)
    expect(v.text.length).toBeLessThanOrEqual(3)
    const red = t('health.level.red')
    const flags = v.text.map((l) => l.startsWith(red))
    expect(flags).toEqual([...flags].sort((a, b) => Number(b) - Number(a)))
  })
})
