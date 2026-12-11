import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { CompWindow } from '@/types/facts'
import { addTable, addTitledSlide, TABLE_MAX_ROWS, worstLevel } from '../primitives'
import { FONT, LEVEL_COLOR, THEME } from '../theme'

type Add = (pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx) => void

const titled = (pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx, key: string) =>
  addTitledSlide(pptx, `${sys.history.latest.identity.hostname} - ${ctx.t(key)}`)

const note = (ctx: SlideCtx, sheet: string) => (shown: number, total: number) =>
  ctx.t('common.truncated', { shown, total, sheet })

export const addIdentitySlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const id = sys.history.latest.identity
  const av = sys.analysis.facts.availability
  const na = t('common.notAvailable')
  const slide = titled(pptx, sys, ctx, 'value.identity.title')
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
    { y: 1.3, maxRows: TABLE_MAX_ROWS, note: note(ctx, 'Systems') },
  )
}

export const addValueSlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const c = sys.analysis.facts.compression
  const slide = titled(pptx, sys, ctx, 'value.value.title')
  const pre = c?.preCompGiB
  const post = c?.postCompGiB
  if (pre === undefined || post === undefined)
    slide.addText(t('common.notAvailable'), {
      x: 0.5,
      y: 1.5,
      w: 12.3,
      h: 0.5,
      fontFace: FONT,
      fontSize: 14,
      color: THEME.grey,
    })
  else {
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
        x: 0.5,
        y: 1.2,
        w: 12.3,
        h: 3.0,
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
  }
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
    { y: 4.5, maxRows: TABLE_MAX_ROWS, note: note(ctx, 'Systems') },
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
  const slide = titled(pptx, sys, ctx, 'value.mtree.title')
  if (ranked.length === 0) {
    slide.addText(t('value.mtree.none'), {
      x: 0.5,
      y: 1.5,
      w: 12.3,
      h: 0.5,
      fontFace: FONT,
      fontSize: 14,
      color: THEME.grey,
    })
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
        x: 0.5,
        y: 1.2,
        w: 12.3,
        h: 2.9,
        barDir: 'col',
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
      y: 4.2,
      maxRows: 8,
      note: note(ctx, 'MTrees'),
      colors: ranked.map((m) => (flagged.has(m.path) ? THEME.orange : undefined)),
    },
  )
}

export const addCyberSlide: Add = (pptx, sys, ctx) => {
  const { t, fmt } = ctx
  const { mtrees, security } = sys.analysis.facts
  const withInfo = mtrees.filter((m) => m.retentionLockEnabled !== undefined)
  const locked = withInfo.filter((m) => m.retentionLockEnabled).length
  // Unknown data is grey: green would signal compliance we cannot see.
  const level = (rule: string, known: boolean) =>
    known
      ? LEVEL_COLOR[worstLevel(sys.analysis.findings.filter((f) => f.ruleId === rule))]
      : THEME.grey
  const slide = titled(pptx, sys, ctx, 'value.cyber.title')
  const na = t('common.notAvailable')
  const enc =
    security.encryptionEnabled === undefined
      ? na
      : t(security.encryptionEnabled ? 'common.yes' : 'common.no')
  const line = (text: string, y: number, color: string) =>
    slide.addText(text, {
      x: 0.5,
      y,
      w: 12.3,
      h: 0.4,
      fontFace: FONT,
      fontSize: 16,
      bold: true,
      color,
    })
  line(
    t('value.cyber.retentionLock', { locked, total: withInfo.length }),
    1.2,
    level('security.retentionLock', withInfo.length > 0),
  )
  line(
    t('value.cyber.encryption', { state: enc }),
    1.65,
    level('security.encryption', security.encryptionEnabled !== undefined),
  )
  addTable(
    slide,
    [t('value.cyber.path'), t('value.cyber.mode'), t('value.cyber.snapshots')],
    mtrees.map((m) => [
      m.path,
      m.retentionLock ?? na,
      m.snapshots ? `${fmt.num(m.snapshots.total)} / ${fmt.num(m.snapshots.notExpired)}` : na,
    ]),
    { y: 2.3, maxRows: TABLE_MAX_ROWS, note: note(ctx, 'MTrees') },
  )
}
