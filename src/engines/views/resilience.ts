import { THRESHOLDS } from '@engines/findings/rules'
import type { SnapshotDigest } from '@/types/asup'
import type { Mtree } from '@/types/facts'
import { detailView, na, ring, yn } from './helpers'
import type { Tile, Tone, ViewBuilder } from './types'

const LAG_DAYS = 14
/** Factor above which a 7-day dedup counts as real reduction. */
const DEDUP_MIN_FACTOR = 1.05
const GIB_PER_KB = 1 / 1024 / 1024

type Known = boolean | 'unknown' | undefined
const tone = (v: Known): Tone => (v === true ? 'ok' : v === false ? 'orange' : 'unknown')
// Unknown is not "no": only a decisive false counts.
const flagged = (m: Mtree): boolean =>
  m.lockMode === 'none' && m.replicated === false && m.snapshots?.total === 0

const dayKey = (d: Date): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** Last `n` local days ending at the newest digest; one digest per day, the latest wins. */
function lastDays(
  digests: SnapshotDigest[],
  n: number,
): { keys: string[]; byDay: Map<string, SnapshotDigest> } {
  const byDay = new Map<string, SnapshotDigest>()
  for (const d of [...digests].sort((a, b) => a.epoch - b.epoch))
    byDay.set(dayKey(new Date(d.epoch)), d)
  const newest = digests.reduce((m, d) => Math.max(m, d.epoch), Number.NEGATIVE_INFINITY)
  if (!Number.isFinite(newest)) return { keys: [], byDay }
  const end = new Date(newest)
  const keys = Array.from({ length: n }, (_, j) =>
    dayKey(new Date(end.getFullYear(), end.getMonth(), end.getDate() - (n - 1 - j))),
  )
  return { keys, byDay }
}

export const protectionView: ViewBuilder = (sys, { t, fmt }, i) => {
  const { mtrees } = sys.analysis.facts
  const col = (k: string) => t(`resilience.protection.col.${k}`)
  const PROT_COLS = ['lock', 'replica', 'snapshot', 'quota', 'dedup'].map(col)
  const bad = mtrees.filter(flagged).length
  const v = detailView(
    sys,
    i,
    'protection',
    bad ? t('resilience.unprotected', { n: bad, m: mtrees.length }) : undefined,
    t('resilience.protection.title'),
  )
  if (mtrees.length === 0) return { ...v, text: [t('resilience.protection.none')] }
  const cells = (m: Mtree): Tone[] => {
    const lock = m.lockMode === undefined ? undefined : m.lockMode !== 'none'
    const snap = m.snapshots === undefined ? undefined : m.snapshots.total > 0
    const dedup =
      m.comp7d?.totalFactor === undefined ? undefined : m.comp7d.totalFactor > DEDUP_MIN_FACTOR
    const t5 = [tone(lock), tone(m.replicated), tone(snap), tone(m.quotaSet), tone(dedup)]
    return flagged(m) ? t5.map((x, j) => (j < 3 ? 'red' : x)) : t5
  }
  const rows = mtrees.map((m) => ({ m, c: cells(m) }))
  const anyUnknown = rows.some((r) => r.c.includes('unknown'))
  const tiles: Tile[] = [
    {
      label: t('resilience.protection.tile'),
      value: t('resilience.unprotected', { n: bad, m: mtrees.length }),
      tone: bad ? 'red' : anyUnknown ? 'unknown' : 'ok',
    },
  ]
  return {
    ...v,
    tiles,
    charts: [
      {
        kind: 'lights',
        sheet: 'Protection',
        cols: PROT_COLS,
        rows: rows.map(({ m, c }) => ({
          label: m.path,
          link: `s${i}-mtree`,
          cells: c.map((x, j): Tile => ({ label: PROT_COLS[j] ?? '', value: '', tone: x })),
        })),
      },
    ],
    tables: [
      {
        headers: [col('path'), ...PROT_COLS],
        rows: mtrees.map((m) => [
          m.path,
          na(t, m.lockMode),
          m.replicated === 'unknown' ? t('common.notAvailable') : yn(t, m.replicated),
          m.snapshots === undefined ? t('common.notAvailable') : String(m.snapshots.total),
          yn(t, m.quotaSet),
          fmt.factor(m.comp7d?.totalFactor),
        ]),
        tones: rows.map((r) => (flagged(r.m) ? 'red' : undefined)),
        sheet: 'Protection',
      },
    ],
  }
}

export const replicationDetailView: ViewBuilder = (sys, { t, fmt }, i) => {
  const detail = sys.analysis.facts.replicationDetail
  const v = detailView(sys, i, 'replicationDetail', undefined, t('resilience.replication.title'))
  if (!detail || detail.rows.length === 0) return { ...v, text: [t('resilience.replication.none')] }
  const ctxs = [...new Set(detail.rows.map((r) => r.ctx))].sort((a, b) => a - b)
  const { keys, byDay } = lastDays(sys.history.digests, LAG_DAYS)
  const lagTone = (h: number | undefined): Tone =>
    h === undefined
      ? 'unknown'
      : h > THRESHOLDS.replLagRedH
        ? 'red'
        : h > THRESHOLDS.replLagOrangeH
          ? 'orange'
          : 'ok'
  // Latest row per context, for the efficiency bars.
  const latest = ctxs.map((c) =>
    detail.rows.filter((r) => r.ctx === c).reduce((a, b) => (b.date > a.date ? b : a)),
  )
  const withVol = latest.filter((r) => r.networkKB !== undefined && r.preCompKB !== undefined)
  const notes = withVol
    .filter(
      (r) => (r.networkKB ?? 0) > 0 && Math.abs((r.preCompKB ?? 0) / (r.networkKB ?? 1) - 1) < 0.05,
    )
    .map((r) => t('resilience.replication.noReduction', { ctx: r.ctx }))
  return {
    ...v,
    facts: detail.throttle
      ? [
          {
            label: t('resilience.replication.throttle'),
            value: t('resilience.replication.throttleValue', {
              limit: detail.throttle.limit,
              scheduled: yn(t, detail.throttle.scheduled),
            }),
          },
        ]
      : [],
    charts: [
      ...(keys.length
        ? [
            {
              kind: 'lights' as const,
              sheet: 'Replication detail',
              cols: keys.map((k) => k.slice(5)),
              rows: ctxs.map((c) => ({
                label: String(c),
                cells: keys.map((k): Tile => {
                  const lag = byDay.get(k)?.replLag.find((x) => x.ctx === c)?.lagHours
                  return {
                    label: String(c),
                    value: lag === undefined ? t('common.notAvailable') : fmt.num(lag),
                    tone: lagTone(lag),
                  }
                }),
              })),
            },
          ]
        : []),
      ...(withVol.length
        ? [
            {
              kind: 'bar' as const,
              horizontal: false,
              categories: withVol.map((r) => String(r.ctx)),
              axis: t('resilience.replication.unit'),
              series: [
                {
                  name: t('resilience.replication.network'),
                  values: withVol.map((r) => (r.networkKB ?? 0) * GIB_PER_KB),
                  tone: 'accent' as const,
                },
                {
                  name: t('resilience.replication.preComp'),
                  values: withVol.map((r) => (r.preCompKB ?? 0) * GIB_PER_KB),
                  tone: 'muted' as const,
                },
              ],
            },
          ]
        : []),
    ],
    tables: [
      {
        headers: ['ctx', 'date', 'preComp', 'network', 'syncAsOf', 'lag'].map((k) =>
          t(`resilience.replication.col.${k}`),
        ),
        rows: detail.rows.map((r) => [
          String(r.ctx),
          r.date,
          fmt.num(r.preCompKB),
          fmt.num(r.networkKB),
          na(t, r.syncAsOf),
          fmt.num(r.lagHours),
        ]),
        sheet: 'Replication detail',
      },
    ],
    notes: keys.length ? notes : [t('resilience.replication.lagNone'), ...notes],
  }
}

export const immutabilityView: ViewBuilder = (sys, { t }, i) => {
  const { immutability: imm, mtrees } = sys.analysis.facts
  const v = detailView(sys, i, 'immutability', undefined, t('resilience.immutability.title'))
  const modes = mtrees.filter((m) => m.lockMode !== undefined)
  if (!imm && modes.length === 0) return { ...v, text: [t('resilience.immutability.none')] }
  const n = (x: number | undefined) => (x === undefined ? t('common.notAvailable') : String(x))
  const slices: [string, Tone, (m: Mtree) => boolean][] = [
    ['modeCompliance', 'ok', (m) => m.lockMode === 'compliance'],
    ['modeGovernance', 'accent', (m) => m.lockMode === 'governance'],
    ['modeNone', 'orange', (m) => m.lockMode === 'none'],
  ]
  const unknownN = mtrees.length - modes.length
  const chart = ring([
    ...slices.flatMap(([k, tn, f]) =>
      mtrees.filter(f).map(() => ({ label: t(`resilience.immutability.${k}`), tone: tn })),
    ),
    ...Array.from({ length: unknownN }, () => ({
      label: t('resilience.immutability.modeUnknown'),
      tone: 'unknown' as Tone,
    })),
  ])
  const rows = [
    [t('resilience.immutability.governance'), n(imm?.governanceMtrees)],
    [t('resilience.immutability.compliance'), n(imm?.complianceMtrees)],
    [t('resilience.immutability.state'), na(t, imm?.complianceState)],
    [t('resilience.immutability.cloud'), yn(t, imm?.cloudTier)],
  ]
  return {
    ...v,
    tiles: rows.slice(0, 2).map(([label, value]) => ({
      label: label ?? '',
      value: value ?? '',
      tone: value === t('common.notAvailable') ? 'unknown' : 'accent',
    })),
    charts: chart && modes.length ? [chart] : [],
    facts: rows.slice(2).map(([label, value]) => ({ label: label ?? '', value: value ?? '' })),
    tables: [
      {
        headers: [t('resilience.immutability.field'), t('resilience.immutability.value')],
        rows,
        sheet: 'Immutability',
      },
    ],
  }
}
