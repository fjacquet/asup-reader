import { RULES } from '@engines/findings/rules'
import { subjectTone } from '@engines/views/helpers'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Finding, FindingCategory } from '@/types/facts'
import { addMessageSlide, LAYOUT_B } from '../layout'
import { addTable, TABLE_MAX_ROWS } from '../primitives'
import { FONT, LEVEL_COLOR, SLIDE_H, SLIDE_W, THEME, TONE_COLOR } from '../theme'

const hostOf = (sys: SystemDeckData) => sys.history.latest.identity.hostname
const note = (ctx: SlideCtx, sheet: string) => (shown: number, total: number) =>
  ctx.t('common.truncated', { shown, total, sheet })
const yn = (ctx: SlideCtx, v: boolean | undefined) =>
  v === undefined ? ctx.t('common.notAvailable') : ctx.t(v ? 'common.yes' : 'common.no')
const na = (ctx: SlideCtx, v: string | number | undefined) =>
  v === undefined || v === '' ? ctx.t('common.notAvailable') : String(v)
const cols = (ctx: SlideCtx, prefix: string, keys: string[]) =>
  keys.map((k) => ctx.t(`health.${prefix}.col.${k}`))

function lines(slide: PptxGenJS.Slide, text: string[], y: number, h: number, size = 12): void {
  slide.addText(text.join('\n'), {
    x: 0.5,
    y,
    w: SLIDE_W - 1,
    h,
    fontFace: FONT,
    fontSize: size,
    color: THEME.darkText,
    valign: 'top',
  })
}

/** Colour of the worst finding of `ruleIds` naming `subject`, if any. */
function colorOf(sys: SystemDeckData, ruleIds: string[], subject: string): string | undefined {
  const level = subjectTone(sys.analysis.findings, ruleIds, subject)
  return level === undefined ? undefined : TONE_COLOR[level]
}

export function addReplicationSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const repl = sys.analysis.facts.replication
  const replColor = (c: (typeof repl)[number]) =>
    colorOf(sys, ['replication.state'], c.destination ?? `ctx ${c.ctx}`)
  const okCount = repl.filter((c) => !replColor(c)).length
  const slide = addMessageSlide(
    pptx,
    hostOf(sys),
    repl.length ? ctx.t('deck.title.replication', { ok: okCount, total: repl.length }) : undefined,
    ctx.t('health.replication.title'),
  )
  addTable(
    slide,
    cols(ctx, 'replication', ['ctx', 'mode', 'destination', 'enabled', 'state', 'error']),
    repl.map((c) => [
      String(c.ctx),
      na(ctx, c.mode),
      na(ctx, c.destination),
      yn(ctx, c.enabled),
      na(ctx, c.state),
      na(ctx, c.error),
    ]),
    {
      y: 1.3,
      maxRows: TABLE_MAX_ROWS,
      note: note(ctx, 'Replication'),
      colors: repl.map(replColor),
    },
  )
}

export function addErrorsSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const { alerts, alertsHistory, stability: s } = sys.analysis.facts
  const slide = addMessageSlide(
    pptx,
    hostOf(sys),
    t('deck.title.errors', { count: alerts.length }),
    t('health.errors.title'),
  )
  addTable(
    slide,
    cols(ctx, 'errors', ['id', 'severity', 'class', 'object', 'message']),
    alerts.map((a) => [a.id, a.severity, a.class, a.object, a.message]),
    {
      y: 1.3,
      maxRows: 6,
      note: note(ctx, 'Alerts'),
      colors: alerts.map((a) => colorOf(sys, ['alerts.active'], a.id)),
    },
  )
  lines(
    slide,
    [
      t('health.errors.history', { count: alertsHistory.length }),
      t('health.errors.stability', {
        reboots: ctx.fmt.num(s.reboots),
        lifetime: ctx.fmt.num(s.crashesLifetime),
        sinceBoot: ctx.fmt.num(s.crashesSinceBoot),
        kernel: s.kernelErrorLines.length,
        pci: s.pciErrorLines.length,
      }),
    ],
    5.7,
    0.9,
  )
}

export function addHardwareSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const { enclosures, ports, diskStates: d, nvram } = sys.analysis.facts
  const slide = addMessageSlide(
    pptx,
    hostOf(sys),
    d?.total === undefined || d.failed === undefined
      ? undefined
      : t('deck.title.hardware', { failed: d.failed, total: d.total }),
    t('health.hardware.title'),
  )
  const { chart, table } = LAYOUT_B
  const slices = [
    { label: t('deck.chart.inUse'), value: d?.inUse, color: THEME.teal },
    { label: t('deck.chart.spare'), value: d?.spare, color: THEME.grey },
    { label: t('deck.chart.failed'), value: d?.failed, color: LEVEL_COLOR.red },
  ].filter((x): x is typeof x & { value: number } => x.value !== undefined)
  if (slices.length)
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: t('health.hardware.title'),
          labels: slices.map((x) => x.label),
          values: slices.map((x) => x.value),
        },
      ],
      {
        x: chart.x,
        y: chart.y,
        w: chart.w,
        h: 3.9,
        holeSize: 55,
        chartColors: slices.map((x) => x.color),
        showLegend: true,
        legendPos: 'b',
        legendFontFace: FONT,
        legendFontSize: 12,
        showValue: true,
        showPercent: false,
        dataLabelColor: THEME.white,
        dataLabelFontFace: FONT,
        dataLabelFontSize: 12,
      },
    )
  lines(
    slide,
    [
      t('health.hardware.disks', {
        inUse: ctx.fmt.num(d?.inUse),
        spare: ctx.fmt.num(d?.spare),
        failed: ctx.fmt.num(d?.failed),
        total: ctx.fmt.num(d?.total),
      }),
      t('health.hardware.nvram', {
        errors: na(ctx, nvram?.errorsLine),
        batteries: nvram?.batteryStatuses.join(', ') || t('common.notAvailable'),
      }),
    ],
    5.3,
    1.3,
  )
  addTable(
    slide,
    cols(ctx, 'hardware', ['id', 'model', 'serial', 'state', 'capacity']),
    enclosures.map((e) => [e.id, e.model, e.serial, e.state, e.capacity]),
    {
      ...table,
      y: chart.y,
      maxRows: 3,
      fontSize: 9,
      note: note(ctx, 'Enclosures'),
      noteY: 3.4,
    },
  )
  const flagged = ['network.drops', 'network.linkDown', 'network.mtu']
  addTable(
    slide,
    cols(ctx, 'hardware', ['name', 'speed', 'link', 'mtu']),
    ports.map((p) => [
      p.name,
      na(ctx, p.speed),
      p.linkUp === undefined
        ? t('common.notAvailable')
        : t(p.linkUp ? 'health.hardware.up' : 'health.hardware.down'),
      na(ctx, p.mtu),
    ]),
    {
      ...table,
      y: 3.9,
      maxRows: 6,
      fontSize: 10,
      note: note(ctx, 'Ports'),
      noteY: 6.5,
      colors: ports.map((p) => colorOf(sys, flagged, p.name)),
    },
  )
}

export function addSecuritySlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const { certificates, security: sec, ntp } = sys.analysis.facts
  const items = sys.analysis.findings.filter(
    (f) => f.ruleId.startsWith('security.') || f.ruleId === 'time.ntp',
  ).length
  const slide = addMessageSlide(
    pptx,
    hostOf(sys),
    t('deck.title.security', { count: items }),
    t('health.security.title'),
  )
  addTable(
    slide,
    cols(ctx, 'security', ['kind', 'subject', 'validUntil']),
    certificates.map((c) => [c.kind, c.subject, ctx.fmt.date(c.validUntil)]),
    {
      y: 1.3,
      maxRows: 8,
      note: note(ctx, 'Certificates'),
      colors: certificates.map((c) => colorOf(sys, ['security.certificate'], c.subject || c.kind)),
    },
  )
  lines(
    slide,
    [
      t('health.security.ntp', {
        enabled: yn(ctx, ntp?.enabled),
        server: na(ctx, ntp?.lastSyncServer),
      }),
      t('health.security.tls', { tls: na(ctx, sec.tlsVersion) }),
      t('health.security.mfa', { mfa: yn(ctx, sec.mfaEnforced) }),
      t('health.security.services', {
        services: sec.servicesEnabled.join(', ') || t('common.notAvailable'),
      }),
    ],
    5.0,
    1.8,
  )
}

const CATEGORIES: FindingCategory[] = ['security', 'configuration', 'operations']

export function addAttentionSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const findings: Finding[] = CATEGORIES.flatMap((c) =>
    sys.analysis.findings.filter((f) => f.category === c),
  )
  const count = (level: Finding['level']) => findings.filter((f) => f.level === level).length
  const slide = addMessageSlide(
    pptx,
    hostOf(sys),
    t('deck.title.attention', { red: count('red'), orange: count('orange') }),
    t('health.attention.title'),
  )
  addTable(
    slide,
    cols(ctx, 'attention', ['level', 'category', 'rule', 'subject', 'value', 'source']),
    findings.map((f) => [
      t(`health.level.${f.level}`),
      t(`rules.category.${f.category}`),
      t(`rules.${f.ruleId}.label`),
      f.subject,
      f.value,
      f.source,
    ]),
    {
      y: 1.3,
      maxRows: 6,
      note: note(ctx, 'Attention'),
      colors: findings.map((f) => LEVEL_COLOR[f.level]),
    },
  )
  const ids = RULES.map((r) => r.id).filter((id) => findings.some((f) => f.ruleId === id))
  if (ids.length)
    slide.addText(
      `${t('health.attention.legend')}: ${ids.map((id) => t(`rules.${id}.condition`)).join(' | ')}`,
      {
        x: 0.5,
        y: SLIDE_H - 1.4,
        w: SLIDE_W - 1,
        h: 0.8,
        fontFace: FONT,
        fontSize: 9,
        color: THEME.grey,
        valign: 'top',
      },
    )
}
