import { THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { LANGS, type SystemDeckData } from '@/types/deck'
import type { Mtree } from '@/types/facts'
import { minimalSystem, testCtx } from '../../test/deck'
import { DETAIL_KEYS } from './keys'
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

describe('boundaries and edge cases', () => {
  const lagTone = (h: number) => {
    const epoch = new Date(2026, 5, 10, 12).getTime()
    const base = minimalSystem().history.digests[0] ?? ({} as never)
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-06-10' }] } }, [
        { ...base, epoch, replLag: [{ ctx: 1, lagHours: h }] },
      ]),
      ctx,
      0,
    )
    return lights(v.charts[0]).rows[0]?.cells.at(-1)?.tone
  }
  it('lag uses the findings thresholds with strict >', () => {
    const { replLagOrangeH: o, replLagRedH: r } = THRESHOLDS
    expect([o, o + 1, r, r + 1].map(lagTone)).toEqual(['ok', 'orange', 'orange', 'red'])
  })
  it('dedup cutoff 1.05 is strict', () => {
    const tone = (f: number) =>
      lights(
        protectionView(withFacts({ mtrees: [mt({ comp7d: { totalFactor: f } as never })] }), ctx, 0)
          .charts[0],
      ).rows[0]?.cells[4]?.tone
    expect([1.05, 1.06].map(tone)).toEqual(['orange', 'ok'])
  })
  it('matrix and heatmap name their Excel tab', () => {
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-06-10' }] } }),
      ctx,
      0,
    )
    expect(lights(protectionView(withFacts({ mtrees: [mt({})] }), ctx, 0).charts[0]).sheet).toBe(
      'Protection',
    )
    expect(lights(v.charts[0]).sheet ?? 'none').toBe(v.charts[0] ? 'Replication detail' : 'none')
  })
  it('zero volumes give no reduction note and no NaN', () => {
    for (const [preCompKB, networkKB] of [
      [0, 0],
      [0, 100],
      [100, 0],
    ]) {
      const v = replicationDetailView(
        withFacts({ replicationDetail: { rows: [{ ctx: 1, date: 'd', preCompKB, networkKB }] } }),
        ctx,
        0,
      )
      expect(v.notes.filter((n) => n.includes('no reduction'))).toEqual([])
      expect(JSON.stringify(v)).not.toMatch(/NaN|Infinity/)
    }
  })
  it('no digests: heatmap replaced by a note', () => {
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: 'd' }] } }, []),
      ctx,
      0,
    )
    expect(v.charts.some((c) => c.kind === 'lights')).toBe(false)
    expect(v.notes).toContain(t('resilience.replication.lagNone'))
  })
  it('known compliance count 0 is not green', () => {
    const v = immutabilityView(
      withFacts({ immutability: { governanceMtrees: 0, complianceMtrees: 0 }, mtrees: [] }),
      ctx,
      0,
    )
    expect(v.tiles.map((x) => x.tone)).not.toContain('ok')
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

describe('order', () => {
  it('resilience views follow identity and value', () => {
    expect(DETAIL_KEYS.slice(0, 5)).toEqual([
      'identity',
      'value',
      'protection',
      'replicationDetail',
      'immutability',
    ])
  })
})

describe('i18n', () => {
  const group = (prefix: string, ks: string[]) => ks.map((k) => `resilience.${prefix}.${k}`)
  const keys = [
    'resilience.unprotected',
    ...group('protection', ['title', 'none', 'tile']),
    ...group('protection.col', ['lock', 'replica', 'snapshot', 'quota', 'dedup', 'path']),
    ...group('replication', [
      'title',
      'none',
      'lagNone',
      'network',
      'preComp',
      'unit',
      'noReduction',
      'throttle',
      'throttleValue',
    ]),
    ...group('replication.col', ['ctx', 'date', 'preComp', 'network', 'syncAsOf', 'lag']),
    ...group('immutability', [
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
    ]),
    'deck.moreRows',
  ]
  it.each(LANGS)('%s resolves every key', (lang) => {
    const tr = createT(lang)
    for (const k of keys) expect(tr(k), `${lang}:${k}`).not.toBe(k)
  })
})
