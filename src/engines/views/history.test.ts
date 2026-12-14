import { THRESHOLDS } from '@engines/findings/rules'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { SnapshotDigest } from '@/types/asup'
import { LANGS, type SystemDeckData } from '@/types/deck'
import capDe from '../../i18n/de/capacity.json'
import capEn from '../../i18n/en/capacity.json'
import capFr from '../../i18n/fr/capacity.json'
import capIt from '../../i18n/it/capacity.json'
import { minimalSystem, testCtx } from '../../test/deck'
import { fileAgeView } from './capacity'
import { historyEvents, historyView } from './history'
import { DETAIL_KEYS } from './keys'
import type { Chart } from './types'

const ctx = testCtx()
const { t } = ctx
const base = minimalSystem().history.digests[0] as SnapshotDigest
const dg = (day: number, o: Partial<SnapshotDigest> = {}): SnapshotDigest => ({
  ...base,
  epoch: day * 10,
  date: `2026-06-${String(day).padStart(2, '0')}`,
  version: '7.10',
  uptimeDays: undefined,
  mtrees: [],
  ...o,
})
const withDigests = (digests: SnapshotDigest[], facts: object = {}): SystemDeckData => {
  const sys = minimalSystem()
  return {
    ...sys,
    history: { ...sys.history, digests },
    analysis: { ...sys.analysis, facts: { ...sys.analysis.facts, ...facts } },
  }
}
const line = (c: Chart | undefined) => c as Extract<Chart, { kind: 'line' }>
const mt = (path: string, sizeGiB?: number, factor7d?: number) => ({ path, sizeGiB, factor7d })

describe('keys', () => {
  it('fileAge follows capacityTrend, history is last before attention', () => {
    expect(DETAIL_KEYS[DETAIL_KEYS.indexOf('capacityTrend') + 1]).toBe('fileAge')
    expect(DETAIL_KEYS.slice(-2)).toEqual(['history', 'attention'])
  })
})

describe('historyEvents', () => {
  it('a version change is one version-change row with both versions', () => {
    const v = historyView(withDigests([dg(1), dg(2, { version: '8.1' })]), ctx, 0)
    expect(v.tables[0]?.rows).toEqual([
      ['2026-06-02', t('capacity.history.event.versionChange'), '7.10 → 8.1'],
    ])
    expect(v.tables[0]?.sheet).toBe('System history')
  })
  it('a decreasing uptime is one reboot, an unknown uptime is no event', () => {
    expect(historyEvents([dg(1, { uptimeDays: 50 }), dg(2, { uptimeDays: 2 })])).toHaveLength(1)
    expect(historyEvents([dg(1, { uptimeDays: 50 }), dg(2)])).toEqual([])
    expect(historyEvents([dg(1), dg(2, { uptimeDays: 2 })])).toEqual([])
    expect(historyEvents([dg(1, { uptimeDays: 5 }), dg(2, { uptimeDays: 6 })])).toEqual([])
  })
  it('a single digest has no timeline and no invented event', () => {
    const v = historyView(withDigests([dg(1)]), ctx, 0)
    expect(v.tables).toEqual([])
    expect(v.charts).toEqual([])
    expect(v.text).toContain(t('capacity.history.timelineNone'))
  })
  it('two digests without change say so', () => {
    const v = historyView(withDigests([dg(1), dg(2)]), ctx, 0)
    expect(v.text).toContain(t('capacity.history.timelineQuiet', { n: 2 }))
  })
})

describe('growers and drift', () => {
  it('ranks by delta, not by absolute size, and excludes single-reading mtrees', () => {
    const v = historyView(
      withDigests([
        dg(1, { mtrees: [mt('/big', 9000), mt('/small', 10), mt('/once', 1)] }),
        dg(2, { mtrees: [mt('/big', 9010), mt('/small', 500)] }),
      ]),
      ctx,
      0,
    )
    const c = line(v.charts.find((x) => x.kind === 'line' && x.series[0]?.name === '/small'))
    expect(c.series.map((s) => s.name)).toEqual(['/small', '/big'])
    expect(v.tables.find((x) => x.rows[0]?.[0] === '/small')?.rows.map((r) => r[0])).toEqual([
      '/small',
      '/big',
    ])
  })
  it('keeps the top 5 and ties in original order', () => {
    const paths = ['a', 'b', 'c', 'd', 'e', 'f']
    const v = historyView(
      withDigests([
        dg(1, { mtrees: paths.map((p) => mt(p, 0)) }),
        dg(2, { mtrees: paths.map((p) => mt(p, 10)) }),
      ]),
      ctx,
      0,
    )
    expect(v.tables[0]?.rows.map((r) => r[0])).toEqual(['a', 'b', 'c', 'd', 'e'])
  })
  it('plots only common dates and says the window is narrower', () => {
    const v = historyView(
      withDigests([
        dg(1, { mtrees: [mt('/a', 1)] }),
        dg(2, { mtrees: [mt('/a', 2), mt('/b', 1)] }),
        dg(3, { mtrees: [mt('/a', 3), mt('/b', 5)] }),
      ]),
      ctx,
      0,
    )
    const c = line(v.charts.find((x) => x.kind === 'line' && x.series.length === 2))
    expect(c.categories).toEqual(['2026-06-02', '2026-06-03'])
    expect(v.notes.some((n) => n.includes('2') && n.includes('3'))).toBe(true)
  })
  it('draws the series that share dates and counts the ones left out', () => {
    const days = Array.from({ length: 30 }, (_, k) => k + 1)
    const v = historyView(
      withDigests(
        days.map((d) =>
          dg(d, {
            mtrees: [
              // /x and /y have the largest drift but exist only in disjoint windows.
              ...(d <= 2 ? [mt('/x', 1, 1 + d * 10)] : []),
              ...(d >= 28 ? [mt('/y', 1, 1 + d * 10)] : []),
              ...['/a', '/b', '/c', '/d'].map((p, k) => mt(p, 1, 2 + (k + d) / 100)),
            ],
          }),
        ),
      ),
      ctx,
      0,
    )
    const drift = line(
      v.charts.find((x) => x.kind === 'line' && x.axis === t('capacity.history.drift')),
    )
    const names = drift.series.map((x) => x.name)
    expect(names.filter((n) => n === '/x' || n === '/y')).toHaveLength(1)
    expect(drift.series.length).toBeGreaterThanOrEqual(2)
    expect(drift.categories.length).toBeGreaterThanOrEqual(2)
    expect(v.notes).toContain(t('capacity.history.dropped', { count: 1 }))
  })
  it('keeps the first series and drops the one sharing no date with it', () => {
    const v = historyView(
      withDigests([
        dg(1, { mtrees: [mt('/a', 1)] }),
        dg(2, { mtrees: [mt('/a', 2)] }),
        dg(3, { mtrees: [mt('/b', 1)] }),
        dg(4, { mtrees: [mt('/b', 4)] }),
      ]),
      ctx,
      0,
    )
    expect(v.charts.filter((c) => c.kind === 'line')).toHaveLength(2) // alerts + /a
    expect(v.notes).toContain(t('capacity.history.dropped', { count: 1 }))
  })
  it('compression drift is a line over the readings that exist', () => {
    const v = historyView(
      withDigests([
        dg(1, { mtrees: [mt('/a', 1, 3)] }),
        dg(2, { mtrees: [mt('/a', 1)] }),
        dg(3, { mtrees: [mt('/a', 1, 5)] }),
      ]),
      ctx,
      0,
    )
    const c = line(
      v.charts.find((x) => x.kind === 'line' && x.axis === t('capacity.history.drift')),
    )
    expect(c.categories).toEqual(['2026-06-01', '2026-06-03'])
    expect(c.series[0]?.values).toEqual([3, 5])
  })
  it('same-date digests: the later epoch wins', () => {
    const v = historyView(
      withDigests([
        dg(1, { mtrees: [mt('/a', 1)] }),
        dg(2, { epoch: 20, mtrees: [mt('/a', 2)] }),
        dg(2, { epoch: 25, mtrees: [mt('/a', 7)] }),
      ]),
      ctx,
      0,
    )
    const c = line(v.charts.find((x) => x.kind === 'line' && x.series[0]?.name === '/a'))
    expect(c.series[0]?.values).toEqual([ctx.fmt.big(1), ctx.fmt.big(7)])
  })
})

describe('alert line', () => {
  const alertChart = (v: ReturnType<typeof historyView>) =>
    line(v.charts.find((x) => x.kind === 'line' && x.axis === t('capacity.history.alerts')))
  it('skips a day without an alerts section instead of plotting 0, and notes it', () => {
    const v = historyView(
      withDigests([
        dg(1, { alertCount: 2 }),
        dg(2, { alertCount: undefined }),
        dg(3, { alertCount: 0 }),
      ]),
      ctx,
      0,
    )
    const c = alertChart(v)
    expect(c.categories).toEqual(['2026-06-01', '2026-06-03'])
    expect(c.series[0]?.values).toEqual([2, 0])
  })
  it('a single known day drops the chart with a note', () => {
    const v = historyView(
      withDigests([dg(1, { alertCount: 2 }), dg(2, { alertCount: undefined })]),
      ctx,
      0,
    )
    expect(v.charts.some((x) => x.kind === 'line' && x.axis === t('capacity.history.alerts'))).toBe(
      false,
    )
    expect(v.notes.length).toBeGreaterThan(0)
  })
})

describe('fileAgeView', () => {
  const facts = (o: object) => withDigests([dg(1)], o)
  it('not provided without file age: no chart, unknown tiles', () => {
    const v = fileAgeView(
      facts({ fileAge: undefined, cleaning: undefined, memory: undefined, capacity: undefined }),
      ctx,
      0,
    )
    expect(v.charts).toEqual([])
    expect(v.text).toEqual([t('capacity.fileAge.none')])
    expect(v.tiles.every((x) => x.tone === 'unknown')).toBe(true)
  })
  it('draws buckets and tones cleanable with the finding threshold', () => {
    const cap = (cleanableGiB?: number) => ({ usedGiB: 1000, cleanableGiB })
    const buckets = [{ age: '0-1d', files: 3, spaceGiB: 1 }]
    const tone = (c: object, cl?: object) =>
      fileAgeView(facts({ fileAge: { buckets }, cleaning: cl, capacity: c }), ctx, 0).tiles[0]?.tone
    const over = (THRESHOLDS.cleaningBehindPct / 100) * 1000
    expect(tone(cap(over + 1))).toBe('orange')
    expect(tone(cap(over - 1), { schedule: 'Tue' })).toBe('ok')
    expect(tone(cap(over - 1))).toBe('unknown')
    expect(tone(cap(undefined), { schedule: 'Tue' })).toBe('unknown')
    const v = fileAgeView(facts({ fileAge: { buckets }, capacity: cap(1) }), ctx, 0)
    expect(v.charts).toHaveLength(1)
    expect(v.tables[0]?.sheet).toBe('File age')
  })
  it('memory tile needs both values', () => {
    const m = (memory: object) => fileAgeView(facts({ memory }), ctx, 0).tiles[2]?.tone
    expect(m({ totalMiB: 2048 })).toBe('unknown')
    expect(m({ totalMiB: 2048, availableMiB: 1024 })).toBe('muted')
  })
})

describe('i18n', () => {
  const flat = (o: unknown, p = ''): string[] =>
    typeof o === 'string'
      ? [p]
      : Object.entries(o as object).flatMap(([k, v]) => flat(v, p ? `${p}.${k}` : k))
  const json = { en: capEn, fr: capFr, de: capDe, it: capIt }
  const keys = flat(capEn)
  const en = createT('en')
  it.each(LANGS.filter((l) => l !== 'en'))('%s has every key, translated', (lang) => {
    const tr = createT(lang)
    expect(flat(json[lang])).toEqual(keys)
    const mine = keys.filter((k) => /^(fileAge|history)\./.test(k))
    const same = mine.filter((k) => tr(`capacity.${k}`) === en(`capacity.${k}`))
    // loanwords that legitimately match English
    expect(
      same.filter(
        (k) =>
          !/^(history\.(col\.(date|mtree|detail)|event\.versionChange)|fileAge\.col\.files)$/.test(
            k,
          ),
      ),
    ).toEqual([])
  })
})
