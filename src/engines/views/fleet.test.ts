import { describe, expect, it } from 'vitest'
import type { DeckInput } from '@/types/deck'
import { minimalSystem, richSystem, testCtx } from '../../test/deck'
import { fleetAttentionView, fleetView, titleView } from './fleet'
import { statusWord, uptimeDays, worstLevel } from './helpers'

const ctx = testCtx()
const { t } = ctx
const rich = richSystem()
const minimal = minimalSystem()
const input = (over: Partial<DeckInput> = {}): DeckInput => ({
  systems: [rich, minimal],
  failedFiles: [{ file: 'bad.txt', reason: 'not-asup' }],
  customer: 'Acme Corp',
  lang: 'en',
  annex: false,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
  ...over,
})
const tile = (v: ReturnType<typeof titleView>, key: string) =>
  v.tiles.find((x) => x.label === t(`fleet.tile.${key}`))

describe('titleView', () => {
  it('has the title, customer and local date', () => {
    const v = titleView(input(), ctx)
    expect(v.title).toBe(t('fleet.titleSlide'))
    expect(v.subtitle).toBe('Acme Corp · 2026-12-11')
  })
  it('title date is the local date, not UTC', () => {
    expect(titleView(input({ now: new Date(2026, 11, 11, 0, 30) }), ctx).subtitle).toContain(
      '2026-12-11',
    )
  })
  it('has no leading separator without a customer', () => {
    expect(titleView(input({ customer: '' }), ctx).subtitle).toBe('2026-12-11')
  })
  it('status, counts and period tiles; systems tile only with several systems', () => {
    const v = titleView(input(), ctx)
    const worst = worstLevel(rich.analysis.findings.concat(minimal.analysis.findings))
    expect(tile(v, 'status')).toMatchObject({ value: statusWord(t, worst), tone: worst })
    const red = rich.analysis.findings.filter((f) => f.level === 'red').length
    expect(tile(v, 'red')).toMatchObject({ value: String(red), tone: red > 0 ? 'red' : 'ok' })
    const orange = rich.analysis.findings
      .concat(minimal.analysis.findings)
      .filter((f) => f.level === 'orange').length
    expect(tile(v, 'orange')?.tone).toBe(orange > 0 ? 'orange' : 'ok')
    expect(tile(v, 'period')?.value).toMatch(/^\d{4}-\d{2}-\d{2} → \d{4}-\d{2}-\d{2}$/)
    expect(tile(v, 'period')?.tone).toBe('primary')
    expect(v.tiles.map((x) => x.value)).toContain('2')
    expect(titleView(input({ systems: [rich] }), ctx).tiles).toHaveLength(4)
  })
  it('lists failed files with their reason, also with one system', () => {
    const v = titleView(input({ systems: [rich] }), ctx)
    expect(v.tables[0]?.title).toBe(t('fleet.failedFiles'))
    expect(v.tables[0]?.headers).toEqual([t('fleet.col.file'), t('fleet.col.reason')])
    expect(v.tables[0]?.rows).toEqual([['bad.txt', t('ui.failedReason.not-asup')]])
    expect(titleView(input({ failedFiles: [] }), ctx).tables).toEqual([])
  })
  it('does not throw on a zero-system deck', () => {
    const v = titleView(input({ systems: [], failedFiles: [] }), ctx)
    expect(tile(v, 'status')).toMatchObject({ value: t('deck.status.unknown'), tone: 'unknown' })
  })
})

describe('fleetView', () => {
  it('has a row per host, status word first, coloured by worst level', () => {
    const v = fleetView(input(), ctx)
    const level = worstLevel(rich.analysis.findings)
    expect(v.id).toBe('fleet')
    expect(v.tables[0]?.rows.map((r) => r[1])).toEqual(
      [rich, minimal].map((s) => s.history.latest.identity.hostname),
    )
    expect(v.tables[0]?.rows[0]?.[0]).toBe(statusWord(t, level))
    expect(v.tables[0]?.tones?.[0]).toBe(level)
    expect(v.tables[0]?.sheet).toBe('Systems')
  })
  it('uptime column shows the days part only', () => {
    const s = structuredClone(rich)
    s.history.latest.identity.uptime = ' 17:49:21 up 148 days, 3:21, 2 users, load average: 0.10'
    const row = fleetView(input({ systems: [s] }), ctx).tables[0]?.rows[0] ?? []
    expect(row).toContain(uptimeDays(t, s.history.latest.identity.uptime))
    expect(row).toContain('148 days')
    expect(JSON.stringify(row)).not.toContain('load average')
  })
  it('does not print failed files any more', () => {
    expect(JSON.stringify(fleetView(input(), ctx))).not.toContain('bad.txt')
  })
})

describe('fleetAttentionView', () => {
  it('counts red and orange per host, coloured by worst level', () => {
    const v = fleetAttentionView(input(), ctx)
    expect(v.tables[0]?.rows[0]?.[0]).toBe(rich.history.latest.identity.hostname)
    expect(v.tables[0]?.tones?.[0]).toBe(worstLevel(rich.analysis.findings))
    expect(v.tables[0]?.sheet).toBe('Attention')
  })
})

describe('on the minimal fixture', () => {
  it('has no undefined or NaN', () => {
    const i = input({ systems: [minimal, minimal], failedFiles: [] })
    for (const v of [titleView(i, ctx), fleetView(i, ctx), fleetAttentionView(i, ctx)])
      expect(JSON.stringify(v)).not.toMatch(/undefined|NaN/)
  })
})
