import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, testCtx } from '@/test/deck'
import type { SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { attentionView, errorsView, hardwareView, replicationView, securityView } from './health'
import type { View } from './types'

const builders = [replicationView, errorsView, hardwareView, securityView, attentionView]
const all = (sys: SystemDeckData): View[] => builders.map((b) => b(sys, testCtx(), 0))
const withFacts = (sys: SystemDeckData, facts: object, findings?: Finding[]): SystemDeckData => ({
  ...sys,
  analysis: {
    ...sys.analysis,
    facts: { ...sys.analysis.facts, ...facts },
    findings: findings ?? sys.analysis.findings,
  },
})
const finding = (sys: SystemDeckData, o: Partial<Finding>): Finding =>
  ({ ...(sys.analysis.findings[0] as Finding), ...o }) as Finding

describe('health views', () => {
  it('have ids, host in title and no loose text', () => {
    const sys = richSystem()
    const host = sys.history.latest.identity.hostname
    const views = all(sys)
    expect(views.map((v) => v.id)).toEqual(
      ['replication', 'errors', 'hardware', 'security', 'attention'].map((k) => `s0-${k}`),
    )
    for (const v of views) {
      expect(v.title).toContain(host)
      expect(v.text).toEqual([])
    }
  })

  it('titles are message titles built from the facts', () => {
    const sys = richSystem()
    const f = sys.analysis.facts
    const [repl, err, hw, sec, att] = all(sys)
    expect(repl?.title).toContain(`${f.replication.length} contexts healthy`)
    expect(err?.title).toContain(`${f.alerts.length} error(s)`)
    const d = f.diskStates
    expect(hw?.title).toContain(
      d?.failed === undefined || d.total === undefined
        ? 'Hardware'
        : `${d.failed} failed disk(s) / ${d.total}`,
    )
    const n = sys.analysis.findings.filter(
      (x) => x.ruleId.startsWith('security.') || x.ruleId === 'time.ntp',
    ).length
    expect(sec?.title).toContain(`${n} item(s) to address`)
    const c = (l: string) => sys.analysis.findings.filter((x) => x.level === l).length
    expect(att?.title).toContain(`${c('red')} red, ${c('orange')} orange`)
  })

  it('attention lists findings and a legend table with one row per rule present', () => {
    const sys = richSystem()
    const att = attentionView(sys, testCtx(), 0)
    expect(att.tables[0]?.sheet).toBe('Attention')
    expect(att.tables[0]?.rows).toHaveLength(sys.analysis.findings.length)
    const legend = att.tables[1]
    const rules = new Set(sys.analysis.findings.map((x) => x.ruleId))
    expect(legend?.headers).toEqual(['Rule', 'Legend'])
    expect(legend?.rows).toHaveLength(rules.size)
  })

  it('errors: an active-alert finding makes the Active alerts tile non-ok', () => {
    const sys = richSystem()
    const f = finding(sys, { ruleId: 'alerts.active', level: 'orange', subject: 'W1' })
    const tile = (s: SystemDeckData) =>
      errorsView(s, testCtx(), 0).tiles.find((x) => x.label === 'Active alerts')
    expect(tile(withFacts(sys, {}, [f]))?.tone).toBe('orange')
    expect(tile(withFacts(sys, {}, []))?.tone).toBe('ok')
    expect(errorsView(sys, testCtx(), 0).tiles[1]?.tone).toBe('primary')
  })

  it('errors: no Current Alerts section is unknown, never a green 0', () => {
    const sys = richSystem()
    const { latest } = sys.history
    const stripped = {
      ...sys,
      history: {
        ...sys.history,
        latest: {
          ...latest,
          sections: latest.sections.map((sec) => ({
            ...sec,
            subsections: sec.subsections.filter((x) => x.title !== 'Current Alerts'),
          })),
        },
      },
    }
    const tile = errorsView(stripped, testCtx(), 0).tiles.find((x) => x.label === 'Active alerts')
    expect(tile?.tone).toBe('unknown')
    expect(tile?.value).toBe('n/a')
    expect(errorsView(stripped, testCtx(), 0).title).not.toMatch(/\d+ error/)
  })

  it('hardware draws a doughnut and never prints n/a for failed', () => {
    const sys = richSystem()
    const d = sys.analysis.facts.diskStates
    const chart = hardwareView(sys, testCtx(), 0).charts[0]
    expect(chart?.kind).toBe('doughnut')
    if (chart?.kind === 'doughnut')
      expect(chart.slices.map((s) => s.value)).toEqual(
        [d?.inUse, d?.spare, d?.failed].filter((x) => x !== undefined),
      )
    const v = hardwareView(withFacts(sys, { diskStates: { total: 240 } }), testCtx(), 0)
    expect(v.facts.some((f) => f.label === 'Failed disks')).toBe(false)
    expect(v.charts).toEqual([])
    expect(v.title).not.toContain('failed disk')
  })

  it('hardware doughnut keeps only the known slices', () => {
    const v = hardwareView(
      withFacts(richSystem(), { diskStates: { total: 10, inUse: 9, failed: 1 } }),
      testCtx(),
      0,
    )
    const c = v.charts[0]
    expect(c?.kind === 'doughnut' && c.slices.map((s) => s.label)).toEqual(['In use', 'Failed'])
  })

  it('colours rows by the worst finding naming the subject', () => {
    const sys = richSystem()
    const f = (level: string, ruleId: string, subject: string) =>
      finding(sys, { level, ruleId, subject, value: 'v' } as Partial<Finding>)
    const custom = withFacts(
      sys,
      {
        alerts: [
          { id: 'I1', severity: 'INFO', postTime: '', class: 'c', object: 'o', message: 'm' },
          { id: 'W1', severity: 'WARNING', postTime: '', class: 'c', object: 'o', message: 'm' },
        ],
        ports: [{ name: 'eth0', speed: '10G', linkUp: false, mtu: 1500 }],
        certificates: [{ kind: 'host', subject: 'cn=x', validUntil: '2027-01-01' }],
      },
      [
        f('orange', 'alerts.active', 'W1'),
        f('red', 'network.linkDown', 'eth0'),
        f('orange', 'security.certificate', 'cn=x'),
        f('red', 'security.certificate', 'cn=x'),
      ],
    )
    expect(errorsView(custom, testCtx(), 0).tables[0]?.tones).toEqual([undefined, 'orange'])
    expect(hardwareView(custom, testCtx(), 0).tables[1]?.tones).toEqual(['red'])
    expect(securityView(custom, testCtx(), 0).tables[0]?.tones).toEqual(['red'])
  })

  it('replication tiles: ok only when every context is healthy', () => {
    const sys = richSystem()
    const ctxs = sys.analysis.facts.replication
    const healthy = replicationView(withFacts(sys, {}, []), testCtx(), 0)
    expect(healthy.tiles[0]).toMatchObject({ value: `${ctxs.length} / ${ctxs.length}`, tone: 'ok' })
    expect(healthy.tiles[1]?.tone).toBe('primary')
    for (const level of ['orange', 'red'] as const) {
      const bad = finding(sys, { ruleId: 'replication.state', level, subject: 'x' })
      expect(replicationView(withFacts(sys, {}, [bad]), testCtx(), 0).tiles[0]?.tone).toBe(level)
    }
  })

  it('minimal system: clean, no green on unknown', () => {
    for (const v of all(minimalSystem())) {
      expect(JSON.stringify(v)).not.toMatch(/undefined|NaN/)
      for (const tb of v.tables.filter((x) => x.rows.length === 0))
        expect(tb.headers.length).toBeGreaterThan(0)
    }
    for (const v of all(minimalSystem()))
      for (const tile of v.tiles) if (tile.value.includes('n/a')) expect(tile.tone).not.toBe('ok')
    const err = errorsView(minimalSystem(), testCtx(), 0)
    const reboots = err.tiles.find((x) => x.label === 'Reboots')
    expect(reboots?.tone).toBe('unknown')
    expect(err.tiles.find((x) => x.label === 'Crashes since boot')?.tone).toBe('unknown')
    expect(replicationView(minimalSystem(), testCtx(), 0).tiles).toEqual([])
  })
})
