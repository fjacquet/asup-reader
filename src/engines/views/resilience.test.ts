import { THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { SnapshotDigest } from '@/types/asup'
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
const TIB = 1024 ** 3 // KB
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
    const epoch = Date.UTC(2026, 5, 10, 12) / 1000
    const digest = {
      ...(minimalSystem().history.digests[0] ?? ({} as never)),
      epoch,
      date: '2026-06-10',
      replLag: [{ ctx: 1, lagHours: 3 }],
    }
    const v = replicationDetailView(
      withFacts(
        {
          replicationDetail: {
            rows: [
              { ctx: 1, date: '2026-06-10', preCompKB: TIB * 2, networkKB: TIB * 2, lagHours: 3 },
            ],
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
    const epoch = Date.UTC(2026, 5, 10, 12) / 1000
    const base = minimalSystem().history.digests[0] ?? ({} as never)
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-06-10' }] } }, [
        { ...base, epoch, date: '2026-06-10', replLag: [{ ctx: 1, lagHours: h }] },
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
  it('matrix names its Excel tab, the heatmap does not', () => {
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-06-10' }] } }),
      ctx,
      0,
    )
    expect(lights(protectionView(withFacts({ mtrees: [mt({})] }), ctx, 0).charts[0]).sheet).toBe(
      'Protection',
    )
    // The grid is not a row of the Replication detail tab, so it must not point there.
    expect(lights(v.charts[0]).sheet).toBeUndefined()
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

describe('review fixes', () => {
  const digestOn = (date: string, lag: number) => ({
    ...(minimalSystem().history.digests[0] as SnapshotDigest),
    date,
    epoch: Date.parse(`${date}T12:00:00Z`) / 1000,
    replLag: [{ ctx: 1, lagHours: lag }],
  })
  it('heatmap over a 2-year history ends on the newest digest day', () => {
    const digests = Array.from({ length: 730 }, (_, k) =>
      digestOn(new Date(Date.UTC(2025, 0, 1 + k)).toISOString().slice(0, 10), k % 100),
    )
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-12-31' }] } }, digests),
      ctx,
      0,
    )
    const row = lights(v.charts[0]).rows[0]
    expect(row?.cells).toHaveLength(14)
    expect(row?.cells.every((c) => c.tone !== 'unknown')).toBe(true)
    expect(lights(v.charts[0]).cols.at(-1)).toBe('12-31')
  })
  it('protection tile does not claim 0 unprotected while replicas are unknown', () => {
    const v = protectionView(
      withFacts({ mtrees: [mt({ lockMode: 'none', replicated: 'unknown' }), mt({ path: '/b' })] }),
      ctx,
      0,
    )
    expect(v.tiles[0]?.value).toBe(t('resilience.unprotectedUnknown', { u: 2, m: 2 }))
    expect(v.tiles[0]?.value).not.toContain('0 of')
    expect(v.tiles[0]?.tone).toBe('unknown')
  })
  it('protection table translates lock mode', () => {
    const v = protectionView(withFacts({ mtrees: [mt({ lockMode: 'none' })] }), ctx, 0)
    expect(v.tables[0]?.rows[0]?.[1]).toBe(t('resilience.immutability.modeNone'))
  })
  it('throttle limit unlimited is translated', () => {
    const v = replicationDetailView(
      withFacts({
        replicationDetail: {
          rows: [{ ctx: 1, date: '2026-06-10' }],
          throttle: { scheduled: false, limit: 'unlimited' },
        },
      }),
      ctx,
      0,
    )
    expect(v.facts[0]?.value).toContain(t('resilience.replication.unlimited'))
  })
  it('protection.none says not provided when the section is absent, empty when present', () => {
    const sys = withFacts({ mtrees: [] })
    const absent = {
      ...sys,
      history: { ...sys.history, latest: { ...sys.history.latest, sections: [] } },
    }
    expect(protectionView(absent, ctx, 0).text).toEqual([t('resilience.protection.none')])
    const present = {
      ...absent,
      history: {
        ...absent.history,
        latest: {
          ...absent.history.latest,
          sections: [
            {
              name: 'S',
              startLine: 0,
              lines: [],
              subsections: [{ title: 'Mtree List', lines: [], tables: [] }],
            },
          ],
        },
      },
    } as never
    expect(protectionView(present, ctx, 0).text).toEqual([t('resilience.protection.empty')])
  })
  it('zero immutability counts follow the orange finding', () => {
    const sys = withFacts({
      immutability: { governanceMtrees: 0, complianceMtrees: 0 },
      mtrees: [],
    })
    const proto =
      sys.analysis.findings[0] ?? ({ ruleId: '', level: 'orange', subject: '', value: '' } as never)
    const withF = {
      ...sys,
      analysis: {
        ...sys.analysis,
        findings: [{ ...proto, ruleId: 'immutability.none', level: 'orange' as const }],
      },
    }
    expect(immutabilityView(withF, ctx, 0).tiles.map((x) => x.tone)).toEqual(['orange', 'orange'])
    expect(immutabilityView(sys, ctx, 0).tiles.map((x) => x.tone)).toEqual(['accent', 'accent'])
  })
  it('noReduction needs more than 1 TiB and takes the newest row', () => {
    const rows = (pre: number) => [
      { ctx: 1, date: '2026-06-10', time: '08:00', preCompKB: TIB * 5, networkKB: TIB },
      { ctx: 1, date: '2026-06-10', time: '20:00', preCompKB: pre, networkKB: pre },
    ]
    const notes = (pre: number) =>
      replicationDetailView(withFacts({ replicationDetail: { rows: rows(pre) } }), ctx, 0).notes
    expect(notes(TIB / 2)).not.toContain(t('resilience.replication.noReduction', { ctx: 1 }))
    expect(notes(TIB * 2)).toContain(t('resilience.replication.noReduction', { ctx: 1 }))
  })
})

describe('colour keys', () => {
  it('protection key explains each tone used, per column', () => {
    const v = protectionView(
      withFacts({
        mtrees: [
          mt({
            path: '/c',
            lockMode: 'compliance',
            replicated: true,
            snapshots: { total: 1, notExpired: 1, expired: 0 },
            quotaSet: true,
            comp7d: { totalFactor: 2 } as never,
          }),
          mt({
            lockMode: 'none',
            replicated: false,
            snapshots: { total: 0, notExpired: 0, expired: 0 },
          }),
          mt({ path: '/b' }),
        ],
      }),
      ctx,
      0,
    )
    const c = lights(v.charts[0])
    const used = new Set(c.rows.flatMap((r) => r.cells.map((x) => x.tone)))
    expect(new Set(c.legend?.map((l) => l.tone))).toEqual(used)
    const ok = c.legend?.find((l) => l.tone === 'ok')
    expect(ok?.label).toContain(t('resilience.protection.col.lock'))
    expect(ok?.label).toContain(t('resilience.protection.col.dedup'))
    expect(c.legend?.find((l) => l.tone === 'unknown')?.label).toBe(t('deck.legend.unknown'))
  })
  it('heatmap key says the cell is lag in hours and gives the thresholds', () => {
    const base = minimalSystem().history.digests[0] as SnapshotDigest
    const day = (d: number, lag: number): SnapshotDigest => ({
      ...base,
      date: `2026-06-0${d}`,
      epoch: Date.UTC(2026, 5, d, 12) / 1000,
      replLag: [{ ctx: 1, lagHours: lag }],
    })
    const v = replicationDetailView(
      withFacts({ replicationDetail: { rows: [{ ctx: 1, date: '2026-06-03' }] } }, [
        day(1, 3),
        day(2, 30),
        day(3, 100),
      ]),
      ctx,
      0,
    )
    const legend = lights(v.charts[0]).legend ?? []
    expect(legend[0]?.tone).toBeUndefined()
    expect(legend[0]?.label).toBe(t('resilience.legend.lagUnit'))
    expect(legend.map((l) => l.tone)).toEqual([undefined, 'ok', 'orange', 'red', 'unknown'])
    const text = legend.map((l) => l.label).join('|')
    expect(text).toContain(String(THRESHOLDS.replLagOrangeH))
    expect(text).toContain(String(THRESHOLDS.replLagRedH))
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
