import { describe, expect, it } from 'vitest'
import type { Finding } from '@/types/facts'
import { minimalSystem, richSystem, testCtx } from '../../test/deck'
import { uptimeDays } from './helpers'
import type { View } from './types'
import { cyberView, identityView, mtreeView, valueView } from './value'

const builders = { identityView, valueView, mtreeView, cyberView }
const ctx = testCtx()
const { t } = ctx

describe.each(Object.entries(builders))('%s on the minimal fixture', (_, build) => {
  it('has no undefined or NaN, no green', () => {
    const s = JSON.stringify(build(minimalSystem(), ctx, 0))
    expect(s).not.toMatch(/undefined|NaN/)
    expect(s).not.toContain('"ok"')
  })
})

describe('ids', () => {
  it('are per system', () => {
    expect(identityView(richSystem(), ctx, 2).id).toBe('s2-identity')
    expect(cyberView(richSystem(), ctx, 1).id).toBe('s1-cyber')
  })
})

describe('identityView', () => {
  it('has availability and uptime tiles, uptime as days', () => {
    const sys = richSystem()
    const v = identityView(sys, ctx, 0)
    expect(v.tiles.map((x) => x.tone)).toEqual(['accent', 'accent'])
    const up = uptimeDays(t, sys.history.latest.identity.uptime)
    expect(v.tiles[1]?.value).toBe(up)
    expect(up).toBe(
      t('fleet.uptimeDays', {
        count: Number(/up\s+(\d+)/.exec(sys.history.latest.identity.uptime ?? '')?.[1]),
      }),
    )
    const raw = sys.history.latest.identity.uptime ?? 'x'
    expect(JSON.stringify(v.tiles)).not.toContain(raw)
  })
  it('uptime tile is n/a when the uptime has no day count', () => {
    const sys = minimalSystem()
    const history = {
      ...sys.history,
      latest: {
        ...sys.history.latest,
        identity: { ...sys.history.latest.identity, uptime: undefined },
      },
    }
    expect(identityView({ ...sys, history }, ctx, 0).tiles[1]?.value).toBe(t('common.notAvailable'))
  })
})

describe('valueView', () => {
  it('charts pre and post comp with primary/accent', () => {
    const v = valueView(richSystem(), ctx, 0)
    const c = v.charts[0]
    expect(c?.kind).toBe('bar')
    if (c?.kind !== 'bar') return
    expect(c.categories).toEqual([t('value.value.preComp'), t('value.value.postComp')])
    expect(c.series[0]?.tones).toEqual(['primary', 'accent'])
    expect(v.tables[0]?.rows).toHaveLength(3)
  })
  it('minimal: no chart, table kept', () => {
    const v = valueView(minimalSystem(), ctx, 0)
    expect(v.charts).toHaveLength(0)
    expect(v.tables[0]?.rows).toHaveLength(3)
  })
})

describe('mtreeView', () => {
  const sys = richSystem()
  const v = mtreeView(sys, ctx, 0)
  const flagged = sys.analysis.findings.filter((f) => f.ruleId === 'reduction.mtree')
  it('title reflects flagged count', () => {
    const n = new Set(
      flagged
        .map((f) => f.subject)
        .filter((s) => sys.analysis.facts.mtrees.some((m) => m.path === s)),
    ).size
    expect(v.title).toContain(
      n
        ? t('deck.title.mtreeFlagged', { count: sys.analysis.facts.mtrees.length, flagged: n })
        : t('deck.title.mtree', { count: sys.analysis.facts.mtrees.length }),
    )
  })
  it('bar tones: orange when flagged, accent otherwise', () => {
    const c = v.charts[0]
    if (c?.kind !== 'bar') return expect(v.charts).toHaveLength(0)
    for (const [i, p] of c.categories.entries())
      expect(c.series[0]?.tones?.[i]).toBe(
        flagged.some((f) => f.subject === p) ? 'orange' : 'accent',
      )
  })
  it('keeps the Pre-comp column', () => {
    expect(v.tables[0]?.headers).toContain(t('value.mtree.preComp'))
  })
  it('flags a finding subject orange (synthetic)', () => {
    const base = richSystem()
    const path = base.analysis.facts.mtrees[0]?.path ?? '/data/col1/x'
    const f: Finding = {
      ruleId: 'reduction.mtree',
      category: 'operations',
      focus: 'f',
      level: 'orange',
      subject: path,
      value: 'v',
      source: 's',
    }
    const s = { ...base, analysis: { ...base.analysis, findings: [f] } }
    const w = mtreeView(s, ctx, 0)
    expect(w.title).toContain(
      t('deck.title.mtreeFlagged', { count: s.analysis.facts.mtrees.length, flagged: 1 }),
    )
    expect(w.tables[0]?.tones?.[w.tables[0].rows.findIndex((r) => r[0] === path)]).toBe('orange')
  })
})

describe('cyberView', () => {
  const tones = (v: View): string => JSON.stringify(v)
  it('doughnut locked primary, unlocked muted; no status tone; encryption is a fact', () => {
    const v = cyberView(richSystem(), ctx, 0)
    const c = v.charts[0]
    expect(c?.kind).toBe('doughnut')
    if (c?.kind === 'doughnut') expect(c.slices.map((s) => s.tone)).toEqual(['primary', 'muted'])
    expect(tones(v)).not.toMatch(/"(red|orange|ok)"/)
    expect(v.facts).toHaveLength(1)
    expect(v.notes).toHaveLength(0)
  })
})
