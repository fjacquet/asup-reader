import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, testCtx } from '../../test/deck'
import { statusWord, worstLevel } from './helpers'
import { summaryView } from './summary'
import type { View } from './types'

const cellsOf = (v: View) => {
  const c = v.charts[0]
  return c?.kind === 'lights' ? (c.rows[0]?.cells ?? []) : []
}

const ctx = testCtx()
const { t, fmt } = ctx
const KEYS = ['capacity', 'compression', 'alerts', 'hardware', 'replication', 'security']

describe('summaryView', () => {
  it('shows host, status word, six tiles, top findings and full-by date', () => {
    const sys = richSystem()
    const v = summaryView(sys, ctx, 1)
    const worst = worstLevel(sys.analysis.findings)
    expect(v.id).toBe('s1-summary')
    expect(v.title).toBe(
      t('deck.summary.title', {
        host: sys.history.latest.identity.hostname,
        status: statusWord(t, worst),
      }),
    )
    expect(cellsOf(v).map((x) => x.label)).toEqual(KEYS.map((k) => t(`deck.summary.tile.${k}`)))
    expect(cellsOf(v).every((x) => x.link?.startsWith('s1-'))).toBe(true)
    expect(cellsOf(v).map((x) => x.link)).toEqual(
      ['capacityNow', 'value', 'attention', 'hardware', 'replication', 'cyber'].map(
        (k) => `s1-${k}`,
      ),
    )
    expect(cellsOf(v)[2]?.tone).toBe(worst)
    const redFirst = (a: { level: string }, b: { level: string }) =>
      Number(b.level === 'red') - Number(a.level === 'red')
    const top = [...sys.analysis.findings].sort(redFirst).slice(0, 3)
    expect(v.tables).toEqual([])
    expect(v.text.map((l) => top.find((f) => l.includes(f.subject)))).toEqual(top)
    const full = sys.analysis.projection?.dateFull
    if (full) expect(v.notes).toEqual([t('deck.title.trendFull', { date: fmt.date(full) })])
  })
  it('minimal system: unknown tiles are grey n/a, no undefined or NaN', () => {
    const v = summaryView(minimalSystem(), ctx, 0)
    expect(JSON.stringify(v)).not.toMatch(/undefined|NaN/)
    for (const x of cellsOf(v).filter((x) => x.value === t('deck.status.unknown')))
      expect(x.tone).toBe('unknown')
  })
  it('unknown lock info is not a "0 / N" security tile', () => {
    const sys = richSystem()
    const mtrees = [{ name: '/data/a' }, { name: '/data/b' }, { name: '/data/c' }] as never[]
    const facts = {
      ...sys.analysis.facts,
      mtrees,
      security: { ...sys.analysis.facts.security, encryptionEnabled: undefined },
    }
    const v = summaryView({ ...sys, analysis: { ...sys.analysis, facts } }, ctx, 0)
    expect(JSON.stringify(cellsOf(v))).not.toContain('0 / 3')
  })
  it('unknown failed disks is not "n/a / N", and is grey', () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, diskStates: { total: 240 } }
    const hw = cellsOf(summaryView({ ...sys, analysis: { ...sys.analysis, facts } }, ctx, 0))[3]
    expect(hw?.value).not.toContain('n/a / 240')
    expect(hw?.tone).toBe('unknown')
  })
  it('no lock at all keeps the security tile neutral', () => {
    const sys = richSystem()
    const mtrees = [{ name: '/a', retentionLockEnabled: false }] as never[]
    const facts = { ...sys.analysis.facts, mtrees }
    const sec = cellsOf(
      summaryView({ ...sys, analysis: { ...sys.analysis, facts, findings: [] } }, ctx, 0),
    )[5]
    expect(sec).toMatchObject({ value: '0 / 1', tone: 'unknown' })
  })
  it('without findings, says so with no table', () => {
    const sys = richSystem()
    const v = summaryView({ ...sys, analysis: { ...sys.analysis, findings: [] } }, ctx, 0)
    expect(v.tables).toEqual([])
    expect(v.text).toEqual([t('deck.summary.noFindings')])
  })
})
