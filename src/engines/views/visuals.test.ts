import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, testCtx } from '@/test/deck'
import { fiferSystem } from '@/test/fifer'
import type { DeckInput, SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { fleetAttentionView } from './fleet'
import { attentionView, errorsView, replicationView, securityView } from './health'
import { severityTone } from './helpers'
import type { Chart } from './types'

const withFacts = (
  sys: SystemDeckData,
  facts: object,
  findings: Finding[] = [],
): SystemDeckData => ({
  ...sys,
  analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, ...facts }, findings },
})
const finding = (o: Partial<Finding>): Finding =>
  ({ level: 'red', category: 'security', source: 's', value: 'v', ...o }) as Finding
const ctx = testCtx()
const empty = withFacts(minimalSystem(), { replication: [], certificates: [], alerts: [] })

describe('visuals', () => {
  it('no chart when empty', () => {
    for (const b of [replicationView, securityView, errorsView, attentionView])
      expect(b(empty, ctx, 0).charts).toEqual([])
  })

  it('replication ring', () => {
    const sys = withFacts(
      empty,
      {
        replication: [
          { ctx: 1, destination: 'a', state: 'normal' },
          { ctx: 2, destination: 'b', state: 'normal' },
          { ctx: 3, destination: 'c', state: 'disconnected' },
        ],
      },
      [finding({ ruleId: 'replication.state', subject: 'c' })],
    )
    const c = replicationView(sys, ctx, 0).charts[0] as Extract<Chart, { kind: 'doughnut' }>
    expect(c.slices).toEqual([
      { label: 'normal', value: 2, tone: 'ok' },
      { label: 'disconnected', value: 1, tone: 'red' },
    ])
  })

  const certs = [
    { kind: 'host', subject: 'old', validUntil: '2026-12-01' },
    { kind: 'host', subject: 'soon', validUntil: '2026-12-31' },
    { kind: 'host', subject: 'bad', validUntil: 'garbage' },
  ]
  const secSys = withFacts(empty, { certificates: certs }, [
    finding({ ruleId: 'security.certificate', subject: 'old' }),
    finding({ ruleId: 'security.certificate', subject: 'soon', level: 'orange' }),
  ])

  it('security bars', () => {
    const v = securityView(secSys, ctx, 0)
    const c = v.charts[0] as Extract<Chart, { kind: 'bar' }>
    expect(c.horizontal).toBe(true)
    expect(c.categories).toEqual(['old (expired)', 'soon'])
    expect(c.series).toHaveLength(1)
    expect(c.series[0]?.values[0]).toBe(0)
    expect(c.series[0]?.values[1]).toBeGreaterThan(0)
    expect(c.series[0]?.tones).toEqual(['red', 'orange'])
    expect(v.notes.join(' ')).toContain('1')
  })

  it('unparseable date counted, not drawn', () => {
    const c = securityView(secSys, ctx, 0).charts[0] as Extract<Chart, { kind: 'bar' }>
    expect(c.categories).toHaveLength(2)
    expect(c.categories.join()).not.toContain('bad')
  })

  it('ring: the worst tone of a label wins', () => {
    const sys = withFacts(
      empty,
      {
        replication: [
          { ctx: 1, destination: 'a', state: 'normal' },
          { ctx: 2, destination: 'b', state: 'normal' },
        ],
      },
      [finding({ ruleId: 'replication.state', subject: 'b' })],
    )
    const c = replicationView(sys, ctx, 0).charts[0] as Extract<Chart, { kind: 'doughnut' }>
    expect(c.slices).toEqual([{ label: 'normal', value: 2, tone: 'red' }])
  })

  it('security: 17 certificates give 15 bars and a note of 2 not drawn', () => {
    const many = Array.from({ length: 17 }, (_, n) => ({
      kind: 'host',
      subject: `c${n}`,
      validUntil: `2027-01-${String(n + 1).padStart(2, '0')}`,
    }))
    const v = securityView(withFacts(empty, { certificates: many }), ctx, 0)
    expect((v.charts[0] as Extract<Chart, { kind: 'bar' }>).categories).toHaveLength(15)
    expect(v.notes.join(' ')).toContain('2 certificate')
  })

  it('fifer: no ring for not-provided alerts', () => {
    const v = errorsView(fiferSystem(), ctx, 0)
    expect(v.charts.some((c) => c.kind === 'doughnut')).toBe(false)
  })

  it('severityTone never ok', () => {
    for (const s of ['critical', 'warning', 'info', '', 'whatever'])
      expect(severityTone(s)).not.toBe('ok')
  })

  it('fleet attention bars', () => {
    const a = richSystem()
    const b = minimalSystem()
    const input = { systems: [a, b] } as DeckInput
    const c = fleetAttentionView(input, ctx).charts[0] as Extract<Chart, { kind: 'bar' }>
    expect(c.categories).toEqual(input.systems.map((s) => s.history.latest.identity.hostname))
    expect(c.series.map((s) => s.tone)).toEqual(['red', 'orange'])
    expect(c.series[0]?.values).toEqual(
      input.systems.map((s) => s.analysis.findings.filter((f) => f.level === 'red').length),
    )
  })
})
