import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { LANGS, type SystemDeckData } from '@/types/deck'
import type { Mtree } from '@/types/facts'
import { minimalSystem, testCtx } from '../../test/deck'
import { immutabilityView, protectionView, replicationDetailView } from './resilience'
import type { Chart } from './types'

const ctx = testCtx()
const { t } = ctx
const withFacts = (
  facts: object,
  digests?: SystemDeckData['history']['digests'],
): SystemDeckData => {
  const sys = minimalSystem()
  return {
    ...sys,
    history: { ...sys.history, digests: digests ?? sys.history.digests },
    analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, ...facts } },
  }
}
const mt = (o: Partial<Mtree>): Mtree => ({ path: '/data/col1/a', ...o })
const lights = (c: Chart | undefined) => c as Extract<Chart, { kind: 'lights' }>

describe('protectionView', () => {
  const bare = mt({
    lockMode: 'none',
    replicated: false,
    snapshots: { total: 0, notExpired: 0, expired: 0 },
  })
  it('flags a fully unprotected mtree red and says so in the header tile', () => {
    const v = protectionView(
      withFacts({ mtrees: [bare, mt({ path: '/b', lockMode: 'compliance' })] }),
      ctx,
      0,
    )
    const row = lights(v.charts[0]).rows[0]
    expect(row?.cells.map((c) => c.tone).slice(0, 3)).toEqual(['red', 'red', 'red'])
    expect(v.tiles[0]?.value).toBe(t('resilience.unprotected', { n: 1, m: 2 }))
    expect(v.tiles[0]?.tone).toBe('red')
    expect(v.tables[0]?.sheet).toBe('Protection')
  })
  it('an unknown replica cell is unknown and the row is not red', () => {
    const v = protectionView(withFacts({ mtrees: [{ ...bare, replicated: 'unknown' }] }), ctx, 0)
    const tones = lights(v.charts[0]).rows[0]?.cells.map((c) => c.tone)
    expect(tones?.[1]).toBe('unknown')
    expect(tones).not.toContain('red')
    expect(v.tiles[0]?.tone).toBe('unknown')
  })
  it('without mtrees: a note, no chart', () => {
    const v = protectionView(withFacts({ mtrees: [] }), ctx, 0)
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('resilience.protection.none')])
  })
})

describe('replicationDetailView', () => {
  it('without detail: note, no charts', () => {
    const v = replicationDetailView(withFacts({ replicationDetail: undefined }), ctx, 0)
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('resilience.replication.none')])
  })
  it('heatmap: missing day is unknown; efficiency notes a 1.0 ratio', () => {
    const epoch = new Date(2026, 5, 10, 12).getTime()
    const digest = {
      ...(minimalSystem().history.digests[0] ?? ({} as never)),
      epoch,
      replLag: [{ ctx: 1, lagHours: 3 }],
    }
    const v = replicationDetailView(
      withFacts(
        {
          replicationDetail: {
            rows: [{ ctx: 1, date: '2026-06-10', preCompKB: 2048, networkKB: 2048, lagHours: 3 }],
          },
        },
        [digest],
      ),
      ctx,
      0,
    )
    const cells = lights(v.charts[0]).rows[0]?.cells.map((c) => c.tone)
    expect(cells).toHaveLength(14)
    expect(cells?.at(-1)).toBe('ok')
    expect(cells?.slice(0, 13).every((x) => x === 'unknown')).toBe(true)
    expect(v.charts[1]?.kind).toBe('bar')
    expect(v.notes).toEqual([t('resilience.replication.noReduction', { ctx: 1 })])
    expect(v.tables[0]?.sheet).toBe('Replication detail')
  })
})

describe('immutabilityView', () => {
  it('absent facts: note only', () => {
    const v = immutabilityView(withFacts({ immutability: undefined, mtrees: [] }), ctx, 0)
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('resilience.immutability.none')])
  })
  it('present facts: tab Immutability', () => {
    const v = immutabilityView(
      withFacts({ immutability: { governanceMtrees: 2, complianceMtrees: 0 }, mtrees: [] }),
      ctx,
      0,
    )
    expect(v.tables[0]?.sheet).toBe('Immutability')
    expect(v.tiles[0]?.value).toBe('2')
  })
})

describe('i18n', () => {
  const keys = [
    'unprotected',
    'protection.title',
    'protection.none',
    'protection.tile',
    ...['lock', 'replica', 'snapshot', 'quota', 'dedup', 'path'].map((k) => `protection.col.${k}`),
    ...[
      'title',
      'none',
      'lag',
      'efficiency',
      'network',
      'preComp',
      'unit',
      'noReduction',
      'throttle',
      'throttleValue',
    ].map((k) => `replication.${k}`),
    ...['ctx', 'date', 'preComp', 'network', 'syncAsOf', 'lag'].map((k) => `replication.col.${k}`),
    ...[
      'title',
      'none',
      'governance',
      'compliance',
      'state',
      'cloud',
      'modeGovernance',
      'modeCompliance',
      'modeNone',
      'modeUnknown',
      'field',
      'value',
    ].map((k) => `immutability.${k}`),
  ].map((k) => `resilience.${k}`)
  it.each(LANGS)('%s resolves every key', (lang) => {
    const tr = createT(lang)
    for (const k of keys) expect(tr(k), `${lang}:${k}`).not.toBe(k)
  })
})
