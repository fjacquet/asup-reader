import { RULES, THRESHOLDS } from '@engines/findings/rules'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Finding, FindingCategory } from '@/types/facts'
import { addTable, addTitledSlide, TABLE_MAX_ROWS } from '../primitives'
import { FONT, LEVEL_COLOR, SLIDE_H, SLIDE_W, THEME } from '../theme'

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

/** Colour of the first finding of `ruleIds` naming `subject`, if any. */
function colorOf(sys: SystemDeckData, ruleIds: string[], subject: string): string | undefined {
  const f = sys.analysis.findings.find((x) => ruleIds.includes(x.ruleId) && x.subject === subject)
  return f ? LEVEL_COLOR[f.level] : undefined
}

export function addReplicationSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const slide = addTitledSlide(pptx, `${ctx.t('health.replication.title')} - ${hostOf(sys)}`)
  const repl = sys.analysis.facts.replication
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
      colors: repl.map((c) => colorOf(sys, ['replication.state'], c.destination ?? `ctx ${c.ctx}`)),
    },
  )
}

export function addErrorsSlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const { alerts, alertsHistory, stability: s } = sys.analysis.facts
  const slide = addTitledSlide(pptx, `${t('health.errors.title')} - ${hostOf(sys)}`)
  const red = (sev: string) =>
    (THRESHOLDS.redAlertSeverities as readonly string[]).includes(sev.toUpperCase())
  addTable(
    slide,
    cols(ctx, 'errors', ['id', 'severity', 'class', 'object', 'message']),
    alerts.map((a) => [a.id, a.severity, a.class, a.object, a.message]),
    {
      y: 1.3,
      maxRows: TABLE_MAX_ROWS,
      note: note(ctx, 'Alerts'),
      colors: alerts.map((a) => (red(a.severity) ? LEVEL_COLOR.red : LEVEL_COLOR.orange)),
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
  const slide = addTitledSlide(pptx, `${t('health.hardware.title')} - ${hostOf(sys)}`)
  const encMax = 3
  // Sliced here (no addTable note) so the two tables' notes do not collide at the slide bottom.
  addTable(
    slide,
    cols(ctx, 'hardware', ['id', 'model', 'serial', 'state', 'capacity']),
    enclosures.slice(0, encMax).map((e) => [e.id, e.model, e.serial, e.state, e.capacity]),
    { y: 1.3, maxRows: encMax, note: note(ctx, 'Enclosures') },
  )
  const info = [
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
  ]
  if (enclosures.length > encMax) info.push(note(ctx, 'Enclosures')(encMax, enclosures.length))
  lines(slide, info, 2.9, 0.9)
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
      y: 3.9,
      maxRows: 6,
      note: note(ctx, 'Ports'),
      colors: ports.map((p) => (colorOf(sys, flagged, p.name) ? LEVEL_COLOR.orange : undefined)),
    },
  )
}

export function addSecuritySlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t } = ctx
  const { certificates, security: sec, ntp } = sys.analysis.facts
  const slide = addTitledSlide(pptx, `${t('health.security.title')} - ${hostOf(sys)}`)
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
  const slide = addTitledSlide(pptx, `${t('health.attention.title')} - ${hostOf(sys)}`)
  const findings: Finding[] = CATEGORIES.flatMap((c) =>
    sys.analysis.findings.filter((f) => f.category === c),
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
      maxRows: TABLE_MAX_ROWS,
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
