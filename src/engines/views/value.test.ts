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
  it.each([undefined, 'up 3:20'])('uptime tile is n/a when uptime is %s', (uptime) => {
    const sys = minimalSystem()
    const identity = { ...sys.history.latest.identity, uptime }
    const history = { ...sys.history, latest: { ...sys.history.latest, identity } }
    expect(identityView({ ...sys, history }, ctx, 0).tiles[1]?.value).toBe(t('common.notAvailable'))
  })
  it('availability tile is unknown (grey) when n/a', () => {
    const sys = minimalSystem()
    const v = identityView(
      {
        ...sys,
        analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, availability: undefined } },
      },
      ctx,
      0,
    )
    expect(v.tiles[0]?.value).toBe(t('common.notAvailable'))
    expect(v.tiles[0]?.tone).toBe('unknown')
  })
  it('title has host and model, no chart, 10 facts, no table', () => {
    const sys = richSystem()
    const id = sys.history.latest.identity
    const v = identityView(sys, ctx, 0)
    expect(v.title).toContain(id.hostname)
    expect(v.title).toContain(id.model)
    expect(v.charts).toHaveLength(0)
    expect(v.tables).toEqual([])
    expect(v.facts.map((f) => f.label)).toEqual(
      [
        'hostname',
        'model',
        'ddos',
        'serial',
        'chassisSerial',
        'serviceTag',
        'uptime',
        'availSince',
        'availSystem',
        'availFs',
      ].map((k) => t(`value.identity.${k}`)),
    )
    const av = sys.analysis.facts.availability
    expect(v.facts.find((f) => f.label === t('value.identity.availFs'))?.value).toBe(
      ctx.fmt.pct(av?.fsPct),
    )
    expect(v.facts.find((f) => f.label === t('value.identity.availSince'))?.value).toBe(
      ctx.fmt.date(av?.since),
    )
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
    expect(v.tables).toEqual([])
    const c24 = richSystem().analysis.facts.compression?.last24h
    const f24 = v.facts.find((f) => f.label === t('value.value.last24h'))
    expect(f24?.value).toContain(ctx.fmt.factor(c24?.totalFactor))
    expect(f24?.value).toContain(ctx.fmt.factor(c24?.globalFactor))
    expect(f24?.value).toContain(ctx.fmt.factor(c24?.localFactor))
    expect(v.facts.map((f) => f.label)).toContain(t('value.value.last7d'))
    expect(v.facts).toHaveLength(3)
  })
  it('minimal: no chart, facts kept', () => {
    const v = valueView(minimalSystem(), ctx, 0)
    expect(v.charts).toHaveLength(0)
    expect(v.facts).toHaveLength(3)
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
    expect(tones({ ...v, facts: [] })).not.toMatch(/"(red|orange|ok)"/)
    expect(v.facts).toHaveLength(1)
    expect(v.notes).toHaveLength(0)
  })

  it('encryption fact takes the security.encryption finding tone', () => {
    const base = richSystem()
    const f = {
      ...(base.analysis.findings[0] as Finding),
      ruleId: 'security.encryption',
      subject: 'system',
      level: 'orange' as const,
    }
    const none = { ...base, analysis: { ...base.analysis, findings: [] } }
    const bad = { ...base, analysis: { ...base.analysis, findings: [f] } }
    expect(cyberView(none, ctx, 0).facts[0]?.tone).toBeUndefined()
    expect(cyberView(bad, ctx, 0).facts[0]?.tone).toBe('orange')
  })
})

describe('titles and fallbacks', () => {
  it('rich titles carry the message', () => {
    const sys = richSystem()
    const factor = ctx.fmt.factor(sys.analysis.facts.compression?.totalFactor)
    expect(valueView(sys, ctx, 0).title).toContain(factor)
    expect(mtreeView(sys, ctx, 0).title).toContain(`${sys.analysis.facts.mtrees.length} MTrees`)
  })
  it('minimal titles fall back to the topic', () => {
    const sys = minimalSystem()
    const host = sys.history.latest.identity.hostname
    for (const [build, k] of [
      [valueView, 'value'],
      [mtreeView, 'mtree'],
      [cyberView, 'cyber'],
    ] as const)
      expect(build(sys, ctx, 0).title).toBe(`${host} — ${t(`value.${k}.title`)}`)
  })
})

describe('value chart', () => {
  it('values are TiB with the unit in the axis', () => {
    const sys = richSystem()
    const c = sys.analysis.facts.compression
    const ch = valueView(sys, ctx, 0).charts[0]
    expect(ch?.kind === 'bar' && ch.series[0]?.values).toEqual([
      (c?.preCompGiB ?? 0) / 1024,
      (c?.postCompGiB ?? 0) / 1024,
    ])
    expect(ch?.kind === 'bar' && ch.axis).toContain('TiB')
  })
  it('follows decimal units', () => {
    const sys = richSystem()
    const c = sys.analysis.facts.compression
    const ch = valueView(sys, testCtx('en', 'decimal'), 0).charts[0]
    expect(ch?.kind === 'bar' && ch.series[0]?.values[0]).toBeCloseTo(
      ((c?.preCompGiB ?? 0) * 2 ** 30) / 1e12,
      9,
    )
    expect(ch?.kind === 'bar' && ch.axis).toContain('TB')
  })
})

describe('mtree without 7-day factor', () => {
  it('stays in the table as n/a, absent from the chart; flagged level reaches bar tones', () => {
    const base = richSystem()
    const f: Finding = {
      ruleId: 'reduction.mtree',
      category: 'operations',
      focus: 'f',
      level: 'red',
      subject: '/data/col1/a',
      value: 'v',
      source: 's',
    }
    const mt = (path: string, factor?: number) => ({
      path,
      preCompGiB: 1,
      ...(factor ? { comp7d: { totalFactor: factor } } : {}),
    })
    const facts = {
      ...base.analysis.facts,
      mtrees: [mt('/data/col1/a', 2), mt('/data/col1/b', 3), mt('/data/col1/nofactor')],
    }
    const v = mtreeView({ ...base, analysis: { ...base.analysis, facts, findings: [f] } }, ctx, 0)
    const ch = v.charts[0]
    if (ch?.kind !== 'bar') throw new Error('expected bar')
    expect(ch.categories).toEqual(['/data/col1/b', '/data/col1/a'])
    expect(ch.series[0]?.tones).toEqual(['accent', 'red'])
    const row = v.tables[0]?.rows.find((r) => r[0] === '/data/col1/nofactor')
    expect(row?.at(-1)).toBe(t('common.notAvailable'))
    expect(v.tables[0]?.tones).toEqual([undefined, 'red', undefined])
  })
})

describe('cyber details', () => {
  it('slices carry labels and counts; encryption fact is yes/no/n/a, notes empty', () => {
    const sys = richSystem()
    const withInfo = sys.analysis.facts.mtrees.filter((m) => m.retentionLockEnabled !== undefined)
    const locked = withInfo.filter((m) => m.retentionLockEnabled).length
    const v = cyberView(sys, ctx, 0)
    const ch = v.charts[0]
    if (ch?.kind !== 'doughnut') throw new Error('expected doughnut')
    expect(ch.slices.map((x) => x.label)).toEqual([
      t('deck.chart.locked'),
      t('deck.chart.unlocked'),
    ])
    expect(ch.slices.map((x) => x.value)).toEqual([locked, withInfo.length - locked])
    const enc = sys.analysis.facts.security.encryptionEnabled
    expect(v.facts[0]?.value).toBe(
      enc === undefined ? t('common.notAvailable') : t(enc ? 'common.yes' : 'common.no'),
    )
    expect(v.notes).toEqual([])
    expect(cyberView(minimalSystem(), ctx, 0).facts[0]?.value).toMatch(/^(Yes|No|n\/a)$/)
  })
})
