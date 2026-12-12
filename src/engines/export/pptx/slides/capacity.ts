import { THRESHOLDS } from '@engines/findings/rules'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { addFootnote, addMessageSlide, LAYOUT_B } from '../layout'
import { addTable, TABLE_MAX_ROWS } from '../primitives'
import { THEME } from '../theme'

const TOP_DISKS = 12
const { chart: CHART, table: TABLE } = LAYOUT_B
const AXIS = { catAxisLabelFontSize: 10, valAxisLabelFontSize: 10 }

/** Sparse category labels: about 12 across the axis however many samples. */
const labelEvery = (n: number) => String(Math.max(1, Math.ceil(n / 12)))

const max = (xs: number[]) => (xs.length > 0 ? Math.max(...xs) : undefined)
const avg = (xs: number[]) =>
  xs.length > 0 ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined

/** Topic title without the "{{host}} - " prefix, since the message title adds the host itself. */
const topicOf = (ctx: SlideCtx, key: string, host: string) =>
  ctx.t(key, { host }).replace(`${host} - `, '')

export function addCapacityNowSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const { capacity, licenses } = sys.analysis.facts
  const pct = capacity?.usedPct
  const slide = addMessageSlide(
    pptx,
    host,
    pct === undefined ? undefined : t('deck.title.capacityNow', { pct: fmt.pct(pct) }),
    topicOf(ctx, 'capacity.nowTitle', host),
  )
  const color =
    pct === undefined
      ? THEME.grey
      : pct >= THRESHOLDS.usedPctRed
        ? THEME.red
        : pct >= THRESHOLDS.usedPctOrange
          ? THEME.orange
          : THEME.green
  if (capacity?.usedGiB !== undefined && capacity.availGiB !== undefined) {
    const cleanable = Math.min(capacity.cleanableGiB ?? 0, capacity.usedGiB)
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: t('capacity.used'),
          labels: [t('deck.chart.used'), t('deck.chart.cleanable'), t('deck.chart.free')],
          values: [capacity.usedGiB - cleanable, cleanable, capacity.availGiB],
        },
      ],
      {
        ...CHART,
        holeSize: 60,
        chartColors: [color, THEME.orange, THEME.ice],
        showLegend: true,
        legendPos: 'b',
        showPercent: true,
        dataLabelFontSize: 11,
      },
    )
  }
  const rows: string[][] = [
    [t('capacity.size'), fmt.gib(capacity?.sizeGiB)],
    [t('capacity.used'), `${fmt.gib(capacity?.usedGiB)} (${fmt.pct(pct)})`],
    [t('capacity.avail'), fmt.gib(capacity?.availGiB)],
    [t('capacity.cleanable'), fmt.gib(capacity?.cleanableGiB)],
  ]
  if (licenses?.activeTierTiB !== undefined)
    rows.push([
      t('capacity.licensed'),
      t('capacity.licensedVsSize', {
        licensed: fmt.gib(licenses.activeTierTiB * 1024),
        size: fmt.gib(capacity?.sizeGiB),
      }),
    ])
  addTable(slide, [t('deck.perf.metric'), t('xlsx.value')], rows, {
    ...TABLE,
    maxRows: rows.length,
    fontSize: 13,
    colors: [undefined, color],
    note: () => '',
  })
}

export function addCapacityTrendSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const { capacitySeries, projection } = sys.analysis
  const topic = topicOf(ctx, 'capacity.trendTitle', host)
  const slide = addMessageSlide(
    pptx,
    host,
    projection
      ? projection.dateFull
        ? t('deck.title.trendFull', { date: fmt.date(projection.dateFull) })
        : undefined
      : t('deck.title.trendNone'),
    topic,
  )
  const size = projection?.sizeGiB ?? sys.analysis.facts.capacity?.sizeGiB
  if (capacitySeries.length > 0 && size !== undefined) {
    const labels = capacitySeries.map((p) => p.date)
    const flat = (pct: number) => labels.map(() => (size * (pct / 100)) / 1024)
    // lineDash is chart-wide in pptxgenjs, so the dashed references are a second line group.
    // For multi-type charts pptxgenjs reads the options from the 2nd argument, typed any[].
    const multiOpts = {
      ...CHART,
      ...AXIS,
      catAxisLabelFrequency: labelEvery(capacitySeries.length),
      showLegend: true,
      legendPos: 'b',
      showValAxisTitle: true,
      valAxisTitle: t('capacity.usedSeries'),
      valAxisLabelFormatCode: '#,##0.0',
    }
    slide.addChart(
      [
        {
          type: pptx.ChartType.line,
          data: [
            {
              name: t('capacity.usedSeries'),
              labels,
              values: capacitySeries.map((p) => (size - p.availableGiB) / 1024),
            },
          ],
          options: { chartColors: [THEME.teal] },
        },
        {
          type: pptx.ChartType.line,
          data: [
            {
              name: t('deck.chart.thresholdOrange'),
              labels,
              values: flat(THRESHOLDS.usedPctOrange),
            },
            { name: t('deck.chart.thresholdRed'), labels, values: flat(THRESHOLDS.usedPctRed) },
          ],
          options: {
            chartColors: [THEME.orange, THEME.red],
            lineDash: 'dash',
            lineDataSymbol: 'none',
          },
        },
      ],
      multiOpts as never,
    )
  }
  const lines = projection
    ? [
        t('capacity.slope', { slope: fmt.num(projection.slopeGiBPerDay, 1) }),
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
  addTable(
    slide,
    [topic],
    lines.map((l) => [l]),
    { ...TABLE, maxRows: lines.length, fontSize: 13, note: () => '' },
  )
  if (projection) addFootnote(slide, t('capacity.historyNote', { sheet: 'Capacity history' }))
}

export function addPerfSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const { perf } = sys.analysis.facts
  const peakWrite = max(perf.map((p) => p.writeMBs))
  const slide = addMessageSlide(
    pptx,
    host,
    peakWrite === undefined
      ? undefined
      : t('deck.title.perf', { peak: `${fmt.num(peakWrite, 1)} MB/s` }),
    topicOf(ctx, 'capacity.perfTitle', host),
  )
  if (perf.length === 0) {
    addFootnote(slide, t('capacity.noPerf'))
    return
  }
  const labels = perf.map((p) => p.time)
  const common = {
    ...CHART,
    ...AXIS,
    catAxisLabelFrequency: labelEvery(perf.length),
    showLegend: true,
    legendPos: 'b' as const,
  }
  slide.addChart(
    pptx.ChartType.line,
    [
      { name: t('capacity.readMBs'), labels, values: perf.map((p) => p.readMBs) },
      { name: t('capacity.writeMBs'), labels, values: perf.map((p) => p.writeMBs) },
    ],
    { ...common, h: 2.5, chartColors: [THEME.teal, THEME.orange] },
  )
  slide.addChart(
    pptx.ChartType.line,
    [{ name: t('capacity.opsSeries'), labels, values: perf.map((p) => p.opsPerSec) }],
    { ...common, y: CHART.y + 2.7, h: 2.5, chartColors: [THEME.navy] },
  )
  const series: [string, number[]][] = [
    [t('capacity.readMBs'), perf.map((p) => p.readMBs)],
    [t('capacity.writeMBs'), perf.map((p) => p.writeMBs)],
    [t('capacity.opsSeries'), perf.map((p) => p.opsPerSec)],
  ]
  addTable(
    slide,
    [t('deck.perf.metric'), t('deck.perf.peak'), t('deck.perf.average')],
    series.map(([name, xs]) => [name, fmt.num(max(xs), 1), fmt.num(avg(xs), 1)]),
    { ...TABLE, maxRows: series.length, fontSize: 13, note: () => '' },
  )
}

export function addDiskPerfSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  // Disks without latency stay (n/a), sorted last, so the note total matches the Disks tab.
  const disks = [...sys.analysis.facts.disks].sort(
    (a, b) => (b.latencyMs ?? -1) - (a.latencyMs ?? -1),
  )
  const worst = disks[0]?.latencyMs
  const slide = addMessageSlide(
    pptx,
    host,
    worst === undefined ? undefined : t('deck.title.diskPerf', { max: `${fmt.num(worst, 1)} ms` }),
    topicOf(ctx, 'capacity.diskPerfTitle', host),
  )
  // Horizontal bars plot the first category at the bottom, so reverse to put the worst on top.
  const top = disks
    .slice(0, TOP_DISKS)
    .filter((d) => d.latencyMs !== undefined)
    .reverse()
  if (top.length > 0)
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: t('deck.chart.latency'),
          labels: top.map((d) => d.id),
          values: top.map((d) => d.latencyMs ?? 0),
        },
      ],
      {
        ...CHART,
        ...AXIS,
        barDir: 'bar',
        chartColors: [THEME.teal],
        showLegend: false,
        showValAxisTitle: true,
        valAxisTitle: t('deck.chart.latency'),
      },
    )
  addTable(
    slide,
    [t('capacity.colDisk'), t('capacity.colType'), t('capacity.colLatency'), t('capacity.colBusy')],
    disks.map((d) => [
      d.id,
      d.type ?? t('common.notAvailable'),
      fmt.num(d.latencyMs, 1),
      fmt.num(d.busyPct, 1),
    ]),
    {
      ...TABLE,
      maxRows: Math.min(TOP_DISKS, TABLE_MAX_ROWS),
      fontSize: 10,
      noteY: LAYOUT_B.footnoteY,
      note: (shown, total) => t('common.truncated', { shown, total, sheet: 'Disks' }),
    },
  )
}
