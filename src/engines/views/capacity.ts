import { THRESHOLDS } from '@engines/findings/rules'
import type { Translate } from '@/types/deck'
import { detailView, levelOf } from './helpers'
import type { Chart, Tile, Tone, ViewBuilder } from './types'

const TOP_DISKS = 12

const max = (xs: number[]) => (xs.length > 0 ? xs.reduce((a, b) => Math.max(a, b)) : undefined)
const avg = (xs: number[]) =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined

/** Topic title without the "{{host}} - " prefix, since the message title adds the host itself. */
const topicOf = (t: Translate, key: string, host: string) =>
  t(key, { host }).replace(`${host} - `, '')

export const capacityNowView: ViewBuilder = (sys, { t, fmt }, i) => {
  const host = sys.history.latest.identity.hostname
  const { capacity, licenses } = sys.analysis.facts
  const pct = capacity?.usedPct
  const tone = levelOf(sys.analysis.findings, /^capacity\.used$/, pct !== undefined)
  const view = detailView(
    sys,
    i,
    'capacityNow',
    pct === undefined ? undefined : t('deck.title.capacityNow', { pct: fmt.pct(pct) }),
    topicOf(t, 'capacity.nowTitle', host),
  )
  const charts: Chart[] =
    capacity?.usedGiB !== undefined && capacity.availGiB !== undefined
      ? [
          {
            kind: 'doughnut',
            percent: true,
            slices: [
              {
                label: t('deck.chart.used'),
                value: capacity.usedGiB - Math.min(capacity.cleanableGiB ?? 0, capacity.usedGiB),
                tone,
              },
              {
                label: t('deck.chart.cleanable'),
                value: Math.min(capacity.cleanableGiB ?? 0, capacity.usedGiB),
                tone: 'orange',
              },
              { label: t('deck.chart.free'), value: capacity.availGiB, tone: 'muted' },
            ],
          },
        ]
      : []
  const rows = [
    [t('capacity.size'), fmt.gib(capacity?.sizeGiB)],
    [t('capacity.used'), `${fmt.gib(capacity?.usedGiB)} (${fmt.pct(pct)})`],
    [t('capacity.avail'), fmt.gib(capacity?.availGiB)],
    [t('capacity.cleanable'), fmt.gib(capacity?.cleanableGiB)],
    ...(licenses?.activeTierTiB === undefined
      ? []
      : [
          [
            t('capacity.licensed'),
            t('capacity.licensedVsSize', {
              licensed: fmt.gib(licenses.activeTierTiB * 1024),
              size: fmt.gib(capacity?.sizeGiB),
            }),
          ],
        ]),
  ]
  return {
    ...view,
    charts,
    facts: rows.map(([label, value], n) => ({
      label: label ?? '',
      value: value ?? '',
      tone: n === 1 ? tone : undefined,
    })),
  }
}

export const capacityTrendView: ViewBuilder = (sys, { t, fmt }, i) => {
  const host = sys.history.latest.identity.hostname
  const { capacitySeries, projection } = sys.analysis
  const topic = topicOf(t, 'capacity.trendTitle', host)
  const message = projection
    ? projection.dateFull
      ? t('deck.title.trendFull', { date: fmt.date(projection.dateFull) })
      : topic
    : t('deck.title.trendNone')
  const size = projection?.sizeGiB ?? sys.analysis.facts.capacity?.sizeGiB
  const categories = capacitySeries.map((p) => p.date)
  const flat = (sizeGiB: number, pct: number) =>
    categories.map(() => fmt.big(sizeGiB * (pct / 100)))
  const charts: Chart[] =
    capacitySeries.length > 0 && size !== undefined
      ? [
          {
            kind: 'line',
            categories,
            axis: t('capacity.usedSeries', { unit: fmt.unit.big }),
            series: [
              {
                name: t('capacity.usedSeries', { unit: fmt.unit.big }),
                values: capacitySeries.map((p) => fmt.big(p.usedGiB)),
                tone: 'accent',
              },
              {
                name: t('capacity.size'),
                values: capacitySeries.map((p) => fmt.big(p.sizeGiB)),
                tone: 'muted',
                dashed: true,
              },
              {
                name: t('deck.chart.thresholdOrange'),
                values: flat(size, THRESHOLDS.usedPctOrange),
                tone: 'orange',
                dashed: true,
              },
              {
                name: t('deck.chart.thresholdRed'),
                values: flat(size, THRESHOLDS.usedPctRed),
                tone: 'red',
                dashed: true,
              },
            ],
          },
        ]
      : []
  const lines = projection
    ? [
        t('capacity.slope', {
          slope: fmt.num(fmt.small(projection.slopeGiBPerDay), 1),
          unit: fmt.unit.small,
          days: projection.windowDays,
        }),
        t('capacity.window', {
          points: projection.points,
          from: fmt.date(projection.fromDate),
          to: fmt.date(projection.toDate),
        }),
        projection.date80 && t('capacity.date80', { date: fmt.date(projection.date80) }),
        projection.date90 && t('capacity.date90', { date: fmt.date(projection.date90) }),
        projection.dateFull && t('capacity.dateFull', { date: fmt.date(projection.dateFull) }),
      ].filter((l): l is string => !!l)
    : [t('capacity.insufficientHistory')]
  return {
    ...detailView(sys, i, 'capacityTrend', message, topic),
    charts,
    text: lines,
    notes: projection
      ? [
          t('capacity.historyNote', { sheet: 'Capacity history' }),
          ...projection.expansions.map((e) =>
            t('capacity.expansionNote', {
              date: fmt.date(e.date),
              from: fmt.gib(e.fromGiB),
              to: fmt.gib(e.toGiB),
            }),
          ),
        ]
      : [],
  }
}

export const perfView: ViewBuilder = (sys, { t, fmt }, i) => {
  const host = sys.history.latest.identity.hostname
  const { perf } = sys.analysis.facts
  const peakWrite = max(perf.map((p) => p.writeMBs))
  const view = detailView(
    sys,
    i,
    'perf',
    peakWrite === undefined
      ? undefined
      : t('deck.title.perf', { peak: `${fmt.num(peakWrite, 1)} MB/s` }),
    topicOf(t, 'capacity.perfTitle', host),
  )
  if (perf.length === 0) return { ...view, text: [t('capacity.noPerf')] }
  const categories = perf.map((p) => p.time.slice(5, 16).replace('T', ' '))
  const read = { name: t('capacity.readMBs'), values: perf.map((p) => p.readMBs) }
  const write = { name: t('capacity.writeMBs'), values: perf.map((p) => p.writeMBs) }
  const ops = { name: t('capacity.opsSeries'), values: perf.map((p) => p.opsPerSec) }
  return {
    ...view,
    charts: [
      {
        kind: 'line',
        categories,
        series: [
          { ...read, tone: 'accent' },
          { ...write, tone: 'orange' },
        ],
      },
      { kind: 'line', categories, series: [{ ...ops, tone: 'primary' }] },
    ],
    tables: [
      {
        headers: [t('deck.perf.metric'), t('deck.perf.peak'), t('deck.perf.average')],
        rows: [read, write, ops].map((s) => [
          s.name,
          fmt.num(max(s.values), 1),
          fmt.num(avg(s.values), 1),
        ]),
        sheet: 'Performance',
      },
    ],
  }
}

export const diskPerfView: ViewBuilder = (sys, { t, fmt }, i) => {
  const host = sys.history.latest.identity.hostname
  // Disks without latency stay (n/a), sorted last, so the note total matches the Disks tab.
  const disks = [...sys.analysis.facts.disks].sort(
    (a, b) => (b.latencyMs ?? -1) - (a.latencyMs ?? -1),
  )
  const worst = disks[0]?.latencyMs
  const top = disks
    .slice(0, TOP_DISKS)
    .flatMap((d) => (d.latencyMs === undefined ? [] : [{ id: d.id, ms: d.latencyMs }]))
  if (disks.length === 0)
    return {
      ...detailView(sys, i, 'diskPerf', undefined, topicOf(t, 'capacity.diskPerfTitle', host)),
      text: [t('capacity.noPerf')],
    }
  return {
    ...detailView(
      sys,
      i,
      'diskPerf',
      worst === undefined
        ? undefined
        : t('deck.title.diskPerf', { max: `${fmt.num(worst, 1)} ms` }),
      topicOf(t, 'capacity.diskPerfTitle', host),
    ),
    charts:
      top.length > 0
        ? [
            {
              kind: 'bar',
              horizontal: true,
              categories: top.map((d) => d.id),
              axis: t('deck.chart.latency'),
              series: [
                {
                  name: t('deck.chart.latency'),
                  values: top.map((d) => d.ms),
                  tone: 'accent',
                },
              ],
            },
          ]
        : [],
    tables: [
      {
        headers: [
          t('capacity.colDisk'),
          t('capacity.colType'),
          t('capacity.colLatency'),
          t('capacity.colBusy'),
        ],
        rows: disks.map((d) => [
          d.id,
          d.type ?? t('common.notAvailable'),
          fmt.num(d.latencyMs, 1),
          fmt.num(d.busyPct, 1),
        ]),
        sheet: 'Disks',
      },
    ],
  }
}

export const fileAgeView: ViewBuilder = (sys, { t, fmt }, i) => {
  const { fileAge, cleaning, memory, capacity } = sys.analysis.facts
  const v = detailView(sys, i, 'fileAge', undefined, t('capacity.fileAge.title'))
  const { cleanableGiB, usedGiB } = capacity ?? {}
  const pct = cleanableGiB === undefined || !usedGiB ? undefined : (cleanableGiB / usedGiB) * 100
  const schedule = cleaning?.schedule
  // Unknown when the cleanable share or the schedule is missing; behind uses the finding's threshold.
  const behind: Tone =
    pct === undefined
      ? 'unknown'
      : pct > THRESHOLDS.cleaningBehindPct
        ? 'orange'
        : schedule === undefined
          ? 'unknown'
          : 'ok'
  const mem =
    memory?.totalMiB !== undefined && memory.availableMiB !== undefined
      ? { total: memory.totalMiB, avail: memory.availableMiB }
      : undefined
  const tiles: Tile[] = [
    { label: t('capacity.fileAge.tileCleanable'), value: fmt.pct(pct), tone: behind },
    {
      label: t('capacity.fileAge.tileSchedule'),
      value: schedule ?? t('common.notAvailable'),
      tone: schedule === undefined ? 'unknown' : 'muted',
    },
    {
      label: t('capacity.fileAge.tileMemory'),
      value: mem
        ? t('capacity.fileAge.memoryOf', {
            avail: fmt.gib(mem.avail / 1024),
            total: fmt.gib(mem.total / 1024),
          })
        : t('common.notAvailable'),
      tone: mem ? 'muted' : 'unknown',
    },
  ]
  if (!fileAge?.buckets.length) return { ...v, tiles, text: [t('capacity.fileAge.none')] }
  return {
    ...v,
    tiles,
    charts: [
      {
        kind: 'bar',
        horizontal: false,
        categories: fileAge.buckets.map((b) => b.age),
        axis: t('capacity.fileAge.unit'),
        series: [
          {
            name: t('capacity.fileAge.unit'),
            values: fileAge.buckets.map((b) => b.files),
            tone: 'accent',
          },
        ],
      },
    ],
    tables: [
      {
        headers: ['age', 'files', 'space'].map((k) => t(`capacity.fileAge.col.${k}`)),
        rows: fileAge.buckets.map((b) => [b.age, fmt.num(b.files), fmt.gib(b.spaceGiB)]),
        sheet: 'File age',
      },
    ],
    notes:
      fileAge.totalFiles === undefined
        ? []
        : [t('capacity.fileAge.total', { n: fmt.num(fileAge.totalFiles) })],
  }
}
