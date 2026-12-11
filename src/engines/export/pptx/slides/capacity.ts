import { THRESHOLDS } from '@engines/findings/rules'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { addTable, addTitledSlide, TABLE_MAX_ROWS } from '../primitives'
import { FONT, SLIDE_W, THEME } from '../theme'

const TOP_DISKS = 12
const CHART = { x: 0.5, y: 1.5, w: SLIDE_W - 1, h: 4.2 }

function text(slide: PptxGenJS.Slide, s: string, y: number, o: PptxGenJS.TextPropsOptions = {}) {
  slide.addText(s, {
    x: 0.5,
    y,
    w: SLIDE_W - 1,
    h: 0.4,
    fontFace: FONT,
    fontSize: 16,
    color: THEME.darkText,
    ...o,
  })
}

/** Sparse category labels: about 12 across the axis however many samples. */
const labelEvery = (n: number) => String(Math.max(1, Math.ceil(n / 12)))

export function addCapacityNowSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const slide = addTitledSlide(pptx, t('capacity.nowTitle', { host }))
  const { capacity, licenses } = sys.analysis.facts
  const pct = capacity?.usedPct
  const color =
    pct === undefined
      ? THEME.grey
      : pct >= THRESHOLDS.usedPctRed
        ? THEME.red
        : pct >= THRESHOLDS.usedPctOrange
          ? THEME.orange
          : THEME.green
  const rows: [string, string, string?][] = [
    [t('capacity.size'), fmt.gib(capacity?.sizeGiB)],
    [t('capacity.used'), `${fmt.gib(capacity?.usedGiB)} (${fmt.pct(pct)})`, color],
    [t('capacity.avail'), fmt.gib(capacity?.availGiB)],
    [t('capacity.cleanable'), fmt.gib(capacity?.cleanableGiB)],
  ]
  rows.forEach(([label, value, c], i) => {
    text(slide, `${label}: ${value}`, 1.4 + i * 0.6, { bold: true, color: c ?? THEME.darkText })
  })
  if (licenses?.activeTierTiB !== undefined)
    text(
      slide,
      `${t('capacity.licensed')}: ${t('capacity.licensedVsSize', {
        licensed: fmt.gib(licenses.activeTierTiB * 1024),
        size: fmt.gib(capacity?.sizeGiB),
      })}`,
      1.4 + rows.length * 0.6,
    )
}

export function addCapacityTrendSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const slide = addTitledSlide(pptx, t('capacity.trendTitle', { host }))
  const { capacitySeries, projection } = sys.analysis
  const size = projection?.sizeGiB ?? sys.analysis.facts.capacity?.sizeGiB
  if (capacitySeries.length > 0 && size !== undefined)
    slide.addChart(
      pptx.ChartType.line,
      [
        {
          name: t('capacity.usedSeries'),
          labels: capacitySeries.map((p) => p.date),
          values: capacitySeries.map((p) => (size - p.availableGiB) / 1024),
        },
      ],
      {
        ...CHART,
        chartColors: [THEME.teal],
        catAxisLabelFontSize: 10,
        valAxisLabelFontSize: 10,
        catAxisLabelFrequency: labelEvery(capacitySeries.length),
        showLegend: false,
        showValAxisTitle: true,
        valAxisTitle: t('capacity.usedSeries'),
        valAxisLabelFormatCode: '#,##0.0',
      },
    )
  if (!projection) {
    text(slide, t('capacity.insufficientHistory'), 5.9, { italic: true, color: THEME.grey })
    return
  }
  const lines = [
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
  text(slide, lines.join('   |   '), 5.9, { fontSize: 13 })
  text(slide, t('capacity.historyNote', { sheet: 'Capacity history' }), 6.5, {
    fontSize: 11,
    italic: true,
    color: THEME.grey,
  })
}

export function addPerfSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const host = sys.history.latest.identity.hostname
  const slide = addTitledSlide(pptx, t('capacity.perfTitle', { host }))
  const { perf } = sys.analysis.facts
  if (perf.length === 0) {
    text(slide, t('capacity.noPerf'), 1.5, { italic: true, color: THEME.grey })
    return
  }
  const labels = perf.map((p) => p.time)
  const common = {
    catAxisLabelFontSize: 9,
    valAxisLabelFontSize: 10,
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
    { ...CHART, h: 2.8, chartColors: [THEME.teal, THEME.orange], ...common },
  )
  slide.addChart(
    pptx.ChartType.line,
    [{ name: t('capacity.opsSeries'), labels, values: perf.map((p) => p.opsPerSec) }],
    { ...CHART, y: 4.4, h: 2.8, chartColors: [THEME.navy], ...common },
  )
}

export function addDiskPerfSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const host = sys.history.latest.identity.hostname
  const slide = addTitledSlide(pptx, t('capacity.diskPerfTitle', { host }))
  // Disks without latency stay (n/a), sorted last, so the note total matches the Disks tab.
  const disks = [...sys.analysis.facts.disks].sort(
    (a, b) => (b.latencyMs ?? -1) - (a.latencyMs ?? -1),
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
      y: 1.3,
      maxRows: Math.min(TOP_DISKS, TABLE_MAX_ROWS),
      note: (shown, total) => t('common.truncated', { shown, total, sheet: 'Disks' }),
    },
  )
}
