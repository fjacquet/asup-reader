import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { CompWindow } from '@/types/facts'
import { addFootnote, addMessageSlide, addStatusTile, LAYOUT_B, statusWord } from '../layout'
import { addTable, TABLE_MAX_ROWS, worstLevel } from '../primitives'
import { FONT, LEVEL_COLOR, THEME } from '../theme'

type Add = (pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx) => void

const note = (ctx: SlideCtx, sheet: string) => (shown: number, total: number) =>
  ctx.t('common.truncated', { shown, total, sheet })

const unknown = (slide: PptxGenJS.Slide, text: string) =>
  slide.addText(text, {
    x: 0.5,
    y: 1.5,
    w: 12.3,
    h: 0.5,
    fontFace: FONT,
    fontSize: 14,
    color: THEME.grey,
  })

export const addIdentitySlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const id = sys.history.latest.identity
  const av = sys.analysis.facts.availability
  const na = t('common.notAvailable')
  const slide = addMessageSlide(
    pptx,
    id.hostname,
    id.model && id.ddosVersion
      ? t('deck.title.identity', { model: id.model, ddos: id.ddosVersion })
      : undefined,
    t('value.identity.title'),
  )
  const tile = (x: number, value: string, label: string) =>
    addStatusTile(slide, { x, y: 1.3, w: 3.5, h: 1.2, color: THEME.teal, value, label })
  tile(0.5, fmt.pct(av?.systemPct), t('value.identity.availSystem'))
  tile(4.2, id.uptime ?? na, t('value.identity.uptime'))
  const rows: [string, string][] = [
    ['hostname', id.hostname],
    ['model', id.model],
    ['ddos', id.ddosVersion],
    ['serial', id.serial],
    ['chassisSerial', id.chassisSerial ?? na],
    ['serviceTag', id.serviceTag ?? na],
    ['uptime', id.uptime ?? na],
    ['availSince', fmt.date(av?.since)],
    ['availSystem', fmt.pct(av?.systemPct)],
    ['availFs', fmt.pct(av?.fsPct)],
  ]
  addTable(
    slide,
    [t('value.identity.field'), t('value.identity.value')],
    rows.map(([k, v]) => [t(`value.identity.${k}`), v]),
    { y: 2.8, maxRows: TABLE_MAX_ROWS, note: note(ctx, 'Systems'), fontSize: 12 },
  )
}

export const addValueSlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const c = sys.analysis.facts.compression
  const slide = addMessageSlide(
    pptx,
    sys.history.latest.identity.hostname,
    c?.totalFactor === undefined
      ? undefined
      : t('deck.title.value', { factor: fmt.factor(c.totalFactor) }),
    t('value.value.title'),
  )
  const pre = c?.preCompGiB
  const post = c?.postCompGiB
  if (pre === undefined || post === undefined) unknown(slide, t('common.notAvailable'))
  else
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: t('value.value.chartSize'),
          labels: [t('value.value.preComp'), t('value.value.postComp')],
          values: [pre / 1024, post / 1024],
        },
      ],
      {
        ...LAYOUT_B.chart,
        barDir: 'col',
        chartColors: [THEME.navy, THEME.teal],
        showValue: true,
        showLegend: false,
        catAxisLabelFontFace: FONT,
        valAxisLabelFontFace: FONT,
        showValAxisTitle: true,
        valAxisTitle: t('value.value.chartSize'),
        dataLabelFormatCode: '#,##0.0',
        valAxisLabelFormatCode: '#,##0.0',
      },
    )
  const win = (label: string, w?: CompWindow) => [
    label,
    fmt.factor(w?.totalFactor),
    fmt.factor(w?.globalFactor),
    fmt.factor(w?.localFactor),
  ]
  const na = t('common.notAvailable')
  addTable(
    slide,
    [
      t('value.value.window'),
      t('value.value.total'),
      t('value.value.global'),
      t('value.value.local'),
    ],
    [
      win(t('value.value.last24h'), c?.last24h),
      win(t('value.value.last7d'), c?.last7d),
      [
        `${t('value.value.reduction')} ${fmt.pct(c?.reductionPct)}`,
        fmt.factor(c?.totalFactor),
        na,
        na,
      ],
    ],
    { ...LAYOUT_B.table, maxRows: TABLE_MAX_ROWS, note: note(ctx, 'Systems') },
  )
}

export const addMtreeSlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const flagged = new Set(
    sys.analysis.findings.filter((f) => f.ruleId === 'reduction.mtree').map((f) => f.subject),
  )
  // MTrees without a 7-day factor stay in the table (N/A), sorted last; only the chart skips them.
  const ranked = [...sys.analysis.facts.mtrees].sort(
    (a, b) => (b.comp7d?.totalFactor ?? -1) - (a.comp7d?.totalFactor ?? -1),
  )
  const top = ranked.filter((m) => m.comp7d?.totalFactor !== undefined).slice(0, 12)
  const flaggedCount = ranked.filter((m) => flagged.has(m.path)).length
  const slide = addMessageSlide(
    pptx,
    sys.history.latest.identity.hostname,
    ranked.length === 0
      ? undefined
      : t('deck.title.mtree', {
          count: ranked.length,
          flagged: `${flaggedCount} ${statusWord(t, 'orange')}`,
        }),
    t('value.mtree.title'),
  )
  if (ranked.length === 0) {
    unknown(slide, t('value.mtree.none'))
    return
  }
  if (top.length > 0)
    slide.addChart(
      pptx.ChartType.bar,
      [
        {
          name: t('value.mtree.factor'),
          labels: top.map((m) => m.path),
          values: top.map((m) => m.comp7d?.totalFactor ?? 0),
        },
      ],
      {
        ...LAYOUT_B.chart,
        barDir: 'bar',
        chartColors: top.map((m) => (flagged.has(m.path) ? THEME.orange : THEME.teal)),
        showValue: true,
        showLegend: false,
        catAxisLabelFontSize: 9,
        catAxisLabelFontFace: FONT,
        valAxisLabelFontFace: FONT,
      },
    )
  addTable(
    slide,
    [t('value.mtree.path'), t('value.mtree.preComp'), t('value.mtree.factor')],
    ranked.map((m) => [m.path, fmt.gib(m.preCompGiB), fmt.factor(m.comp7d?.totalFactor)]),
    {
      ...LAYOUT_B.table,
      maxRows: 12,
      fontSize: 10,
      note: note(ctx, 'MTrees'),
      noteY: LAYOUT_B.footnoteY - 0.4,
      colors: ranked.map((m) => (flagged.has(m.path) ? THEME.orange : undefined)),
    },
  )
}

export const addCyberSlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const { mtrees, security } = sys.analysis.facts
  const withInfo = mtrees.filter((m) => m.retentionLockEnabled !== undefined)
  const locked = withInfo.filter((m) => m.retentionLockEnabled).length
  const slide = addMessageSlide(
    pptx,
    sys.history.latest.identity.hostname,
    withInfo.length > 0 ? t('deck.title.cyber', { locked, total: withInfo.length }) : undefined,
    t('value.cyber.title'),
  )
  const na = t('common.notAvailable')
  const enc =
    security.encryptionEnabled === undefined
      ? na
      : t(security.encryptionEnabled ? 'common.yes' : 'common.no')
  if (withInfo.length > 0) {
    // Lock slice takes the rule's level colour; unlocked stays grey (unknown is never green).
    const lockLevel =
      LEVEL_COLOR[
        worstLevel(sys.analysis.findings.filter((f) => f.ruleId === 'security.retentionLock'))
      ]
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: t('value.cyber.retentionLock', { locked, total: withInfo.length }),
          labels: [t('deck.chart.locked'), t('deck.chart.unlocked')],
          values: [locked, withInfo.length - locked],
        },
      ],
      {
        ...LAYOUT_B.chart,
        holeSize: 55,
        chartColors: [lockLevel, THEME.grey],
        showLegend: true,
        legendPos: 'b',
        legendFontFace: FONT,
        showValue: true,
        dataLabelColor: THEME.white,
      },
    )
  } else unknown(slide, na)
  addTable(
    slide,
    [t('value.cyber.path'), t('value.cyber.mode'), t('value.cyber.snapshots')],
    mtrees.map((m) => [
      m.path,
      m.retentionLock ?? na,
      m.snapshots ? `${fmt.num(m.snapshots.total)} / ${fmt.num(m.snapshots.notExpired)}` : na,
    ]),
    {
      ...LAYOUT_B.table,
      maxRows: TABLE_MAX_ROWS,
      fontSize: 10,
      note: note(ctx, 'MTrees'),
      noteY: LAYOUT_B.footnoteY - 0.4,
    },
  )
  addFootnote(slide, t('value.cyber.encryption', { state: enc }))
}
