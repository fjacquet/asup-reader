import { tbToGiB } from '@engines/parser/fifer'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Concern, FiferExtras } from '@/types/fifer'
import { detailView, na, ring, severityTone } from './helpers'
import type { Chart, Series, Tone, View, ViewTable } from './types'

const NONE: FiferExtras = {
  scores: {},
  concerns: [],
  cves: [],
  lifecycle: {},
  trend: [],
  notProvided: [],
}

const SEVERITY_ORDER = ['high', 'medium', 'low']
const rank = (s: string): number => {
  const n = SEVERITY_ORDER.indexOf(s.toLowerCase())
  return n < 0 ? SEVERITY_ORDER.length : n
}
const byDeduction = (a: Concern, b: Concern) => (b.deduction ?? -1) - (a.deduction ?? -1)

export function fiferView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { scores, lifecycle, trend, customer } = sys.fifer ?? NONE
  const score = (key: keyof typeof scores) => ({
    label: t(`fifer.tile.${key}`),
    value: scores[key] === undefined ? t('common.notAvailable') : fmt.num(scores[key], 2),
    tone: 'primary' as const,
  })
  const big = (tb: number) => fmt.big(tbToGiB(tb))
  // shortcut: projection drawn only when every point has one (no gaps in Series), upgrade if exports mix.
  const projected = trend.every((p) => p.projectedTB !== undefined)
  const series: Series[] = [
    { name: t('fifer.chart.used'), values: trend.map((p) => big(p.usedTB)), tone: 'primary' },
    ...(projected
      ? [
          {
            name: t('fifer.chart.projected'),
            values: trend.map((p) => big(p.projectedTB ?? 0)),
            tone: 'accent' as const,
            dashed: true,
          },
        ]
      : []),
    {
      name: t('fifer.chart.size'),
      values: trend.map((p) => big(p.sizeTB)),
      tone: 'muted',
      dashed: true,
    },
  ]
  const charts: Chart[] =
    trend.length >= 2
      ? [
          {
            kind: 'line',
            categories: trend.map((p) => fmt.date(p.date)),
            series,
            axis: t('fifer.chart.axis', { unit: fmt.unit.big }),
          },
        ]
      : []
  const date = (iso: string | undefined) => (iso ? fmt.date(iso) : t('common.notAvailable'))
  return {
    ...detailView(sys, i, 'fifer', t('fifer.title.main'), t('fifer.tile.risk')),
    tiles: [score('security'), score('operations'), score('configuration'), score('risk')],
    facts: [
      { label: t('fifer.fact.modelEos'), value: date(lifecycle.modelEndOfSupport) },
      { label: t('fifer.fact.ddosEos'), value: date(lifecycle.ddosEndOfSupport) },
      { label: t('fifer.fact.contractStart'), value: date(lifecycle.contractStart) },
      { label: t('fifer.fact.contractEnd'), value: date(lifecycle.contractEnd) },
      { label: t('fifer.fact.customer'), value: na(t, customer) },
    ],
    charts,
    notes: [t('fifer.note.scores')],
  }
}

export function concernsView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { concerns } = sys.fifer ?? NONE
  const count = (sev: string) => concerns.filter((c) => c.severity.toLowerCase() === sev).length
  const [high, medium] = [count('high'), count('medium')]
  const sorted = [...concerns].sort(
    (a, b) => rank(a.severity) - rank(b.severity) || byDeduction(a, b),
  )
  const chart = ring(concerns.map((c) => ({ label: c.severity, tone: severityTone(c.severity) })))
  const table: ViewTable = {
    title: t('fifer.concerns.title'),
    headers: ['category', 'focus', 'severity', 'deduction', 'concern', 'details'].map((k) =>
      t(`fifer.concerns.col.${k}`),
    ),
    rows: sorted.map((c) => [
      c.category,
      c.focus,
      c.severity,
      c.deduction === undefined ? t('common.notAvailable') : fmt.num(c.deduction, 2),
      c.concern,
      c.details,
    ]),
    tones: sorted.map((c) => severityTone(c.severity)),
    sheet: 'Concerns',
  }
  return {
    ...detailView(
      sys,
      i,
      'concerns',
      t('fifer.title.concerns', { count: concerns.length }),
      t('fifer.concerns.title'),
    ),
    tiles: [
      { label: t('fifer.tile.concerns'), value: String(concerns.length), tone: 'primary' },
      { label: t('fifer.tile.high'), value: String(high), tone: high > 0 ? 'red' : 'primary' },
      {
        label: t('fifer.tile.medium'),
        value: String(medium),
        tone: medium > 0 ? 'orange' : 'primary',
      },
    ],
    charts: chart ? [chart] : [],
    tables: [table],
    notes: [t('fifer.note.scores')],
  }
}

const CVE_TONES: [string, Tone][] = [
  ['CRITICAL', 'red'],
  ['HIGH', 'orange'],
  ['MEDIUM', 'accent'],
  ['LOW', 'muted'],
]

export function cveView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { cves } = sys.fifer ?? NONE
  const count = (sev: string) => cves.filter((c) => c.severity.toUpperCase() === sev).length
  const sorted = [...cves].sort((a, b) => (b.cvss ?? -1) - (a.cvss ?? -1))
  const slices = CVE_TONES.map(([label, tone]) => ({ label, value: count(label), tone })).filter(
    (s) => s.value > 0,
  )
  return {
    ...detailView(
      sys,
      i,
      'cve',
      t('fifer.title.cve', { count: cves.length }),
      t('fifer.tile.total'),
    ),
    tiles: [
      { label: t('fifer.tile.total'), value: String(cves.length), tone: 'primary' },
      { label: t('fifer.tile.critical'), value: String(count('CRITICAL')), tone: 'primary' },
      { label: t('fifer.tile.highCve'), value: String(count('HIGH')), tone: 'primary' },
    ],
    charts: slices.length ? [{ kind: 'doughnut', slices }] : [],
    tables: [
      {
        headers: ['id', 'cvss', 'severity', 'published', 'summary'].map((k) =>
          t(`fifer.cve.col.${k}`),
        ),
        rows: sorted.map((c) => [
          c.id,
          c.cvss === undefined ? t('common.notAvailable') : fmt.num(c.cvss, 1),
          c.severity,
          c.published,
          c.summary,
        ]),
        sheet: 'CVEs',
      },
    ],
    notes: [t('fifer.note.cve')],
  }
}
