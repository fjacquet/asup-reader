import type { CompWindow } from '@/types/facts'
import { emptyView, messageTitle, na, subjectTone, uptimeDays, yn } from './helpers'
import type { Tone, View, ViewBuilder } from './types'

const base = (
  sys: Parameters<ViewBuilder>[0],
  i: number,
  kind: 'identity' | 'value' | 'mtree' | 'cyber',
  topic: string,
  message?: string,
): View =>
  emptyView(
    `s${i}-${kind}`,
    kind,
    messageTitle(sys.history.latest.identity.hostname, message ?? topic),
  )

export const identityView: ViewBuilder = (sys, { t, fmt }, i) => {
  const id = sys.history.latest.identity
  const av = sys.analysis.facts.availability
  const rows: [string, string][] = [
    ['hostname', id.hostname],
    ['model', id.model],
    ['ddos', id.ddosVersion],
    ['serial', id.serial],
    ['chassisSerial', na(t, id.chassisSerial)],
    ['serviceTag', na(t, id.serviceTag)],
    ['uptime', na(t, id.uptime)],
    ['availSince', fmt.date(av?.since)],
    ['availSystem', fmt.pct(av?.systemPct)],
    ['availFs', fmt.pct(av?.fsPct)],
  ]
  return {
    ...base(
      sys,
      i,
      'identity',
      t('value.identity.title'),
      id.model && id.ddosVersion
        ? t('deck.title.identity', { model: id.model, ddos: id.ddosVersion })
        : undefined,
    ),
    tiles: [
      {
        label: t('value.identity.availSystem'),
        value: fmt.pct(av?.systemPct),
        tone: av?.systemPct === undefined ? 'unknown' : 'accent',
      },
      { label: t('value.identity.uptime'), value: uptimeDays(t, id.uptime), tone: 'accent' },
    ],
    tables: [
      {
        headers: [t('value.identity.field'), t('value.identity.value')],
        rows: rows.map(([k, v]) => [t(`value.identity.${k}`), v]),
        sheet: 'Systems',
      },
    ],
  }
}

export const valueView: ViewBuilder = (sys, { t, fmt }, i) => {
  const c = sys.analysis.facts.compression
  const pre = c?.preCompGiB
  const post = c?.postCompGiB
  const win = (label: string, w?: CompWindow) => [
    label,
    fmt.factor(w?.totalFactor),
    fmt.factor(w?.globalFactor),
    fmt.factor(w?.localFactor),
  ]
  return {
    ...base(
      sys,
      i,
      'value',
      t('value.value.title'),
      c?.totalFactor === undefined
        ? undefined
        : t('deck.title.value', { factor: fmt.factor(c.totalFactor) }),
    ),
    charts:
      pre === undefined || post === undefined
        ? []
        : [
            {
              kind: 'bar',
              horizontal: false,
              categories: [t('value.value.preComp'), t('value.value.postComp')],
              series: [
                {
                  name: t('value.value.chartSize'),
                  values: [pre / 1024, post / 1024],
                  tone: 'primary',
                  tones: ['primary', 'accent'],
                },
              ],
              axis: t('value.value.chartSize'),
            },
          ],
    tables: [
      {
        headers: [
          t('value.value.window'),
          t('value.value.total'),
          t('value.value.global'),
          t('value.value.local'),
        ],
        rows: [
          win(t('value.value.last24h'), c?.last24h),
          win(t('value.value.last7d'), c?.last7d),
          [
            `${t('value.value.reduction')} ${fmt.pct(c?.reductionPct)}`,
            fmt.factor(c?.totalFactor),
            na(t, undefined),
            na(t, undefined),
          ],
        ],
        sheet: 'Systems',
      },
    ],
  }
}

export const mtreeView: ViewBuilder = (sys, { t, fmt }, i) => {
  const { findings, facts } = sys.analysis
  const level = new Map(
    facts.mtrees.map((m) => [m.path, subjectTone(findings, ['reduction.mtree'], m.path)]),
  )
  // MTrees without a 7-day factor stay in the table (N/A), sorted last; only the chart skips them.
  const ranked = [...facts.mtrees].sort(
    (a, b) => (b.comp7d?.totalFactor ?? -1) - (a.comp7d?.totalFactor ?? -1),
  )
  const top = ranked.filter((m) => m.comp7d?.totalFactor !== undefined).slice(0, 12)
  const flagged = ranked.filter((m) => level.get(m.path)).length
  const v = base(
    sys,
    i,
    'mtree',
    t('value.mtree.title'),
    ranked.length === 0
      ? undefined
      : t(flagged ? 'deck.title.mtreeFlagged' : 'deck.title.mtree', {
          count: ranked.length,
          flagged,
        }),
  )
  if (ranked.length === 0) return { ...v, notes: [t('value.mtree.none')] }
  return {
    ...v,
    charts: top.length
      ? [
          {
            kind: 'bar',
            horizontal: true,
            categories: top.map((m) => m.path),
            series: [
              {
                name: t('value.mtree.factor'),
                values: top.map((m) => m.comp7d?.totalFactor ?? 0),
                tone: 'accent',
                tones: top.map((m): Tone => level.get(m.path) ?? 'accent'),
              },
            ],
          },
        ]
      : [],
    tables: [
      {
        headers: [t('value.mtree.path'), t('value.mtree.preComp'), t('value.mtree.factor')],
        rows: ranked.map((m) => [m.path, fmt.gib(m.preCompGiB), fmt.factor(m.comp7d?.totalFactor)]),
        tones: ranked.map((m) => level.get(m.path)),
        sheet: 'MTrees',
      },
    ],
  }
}

export const cyberView: ViewBuilder = (sys, { t, fmt }, i) => {
  const { mtrees, security } = sys.analysis.facts
  const withInfo = mtrees.filter((m) => m.retentionLockEnabled !== undefined)
  const locked = withInfo.filter((m) => m.retentionLockEnabled).length
  return {
    ...base(
      sys,
      i,
      'cyber',
      t('value.cyber.title'),
      withInfo.length > 0 ? t('deck.title.cyber', { locked, total: withInfo.length }) : undefined,
    ),
    // Retention lock is a fact, not a verdict: primary/muted, never a status tone.
    charts: withInfo.length
      ? [
          {
            kind: 'doughnut',
            slices: [
              { label: t('deck.chart.locked'), value: locked, tone: 'primary' },
              { label: t('deck.chart.unlocked'), value: withInfo.length - locked, tone: 'muted' },
            ],
          },
        ]
      : [],
    tables: [
      {
        headers: [t('value.cyber.path'), t('value.cyber.mode'), t('value.cyber.snapshots')],
        rows: mtrees.map((m) => [
          m.path,
          na(t, m.retentionLock),
          m.snapshots
            ? `${fmt.num(m.snapshots.total)} / ${fmt.num(m.snapshots.notExpired)}`
            : na(t, undefined),
        ]),
        sheet: 'MTrees',
      },
    ],
    facts: [{ label: t('xlsx.encryption'), value: yn(t, security.encryptionEnabled) }],
  }
}
