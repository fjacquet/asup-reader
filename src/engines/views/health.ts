import { findSubsection } from '@engines/facts/lookup'
import { daysUntil } from '@engines/findings/evaluate'
import { RULES } from '@engines/findings/rules'
import type { SlideCtx, SystemDeckData, Translate } from '@/types/deck'
import type { Finding, FindingCategory } from '@/types/facts'
import { countLevel, detailView, levelOf, na, ring, severityTone, subjectTone, yn } from './helpers'
import type { Chart, Tone, View, ViewTable } from './types'

const CATEGORIES: FindingCategory[] = ['security', 'configuration', 'operations']

const MAX_CERTS = 15
const chartOf = (c: Chart | undefined): Chart[] => (c ? [c] : [])

const cols = (t: Translate, prefix: string, keys: string[]) =>
  keys.map((k) => t(`health.${prefix}.col.${k}`))

export function replicationView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t } = ctx
  const { findings, facts } = sys.analysis
  const repl = facts.replication
  const tones = repl.map((c) =>
    subjectTone(findings, ['replication.state'], c.destination ?? `ctx ${c.ctx}`),
  )
  const ok = tones.filter((x) => !x).length
  const table: ViewTable = {
    headers: cols(t, 'replication', ['ctx', 'mode', 'destination', 'enabled', 'state', 'error']),
    rows: repl.map((c) => [
      String(c.ctx),
      na(t, c.mode),
      na(t, c.destination),
      yn(t, c.enabled),
      na(t, c.state),
      na(t, c.error),
    ]),
    tones,
    sheet: 'Replication',
  }
  return {
    ...detailView(
      sys,
      i,
      'replication',
      repl.length ? t('deck.title.replication', { ok, total: repl.length }) : undefined,
      t('health.replication.title'),
    ),
    tiles: repl.length
      ? [
          {
            label: t('health.replication.tile.healthy'),
            value: `${ok} / ${repl.length}`,
            tone: levelOf(findings, /^replication\.state$/, true),
          },
          {
            label: t('health.replication.tile.total'),
            value: String(repl.length),
            tone: 'primary',
          },
        ]
      : [],
    charts: chartOf(
      ring(
        repl.map((c, j) => ({
          label: na(t, c.state),
          tone:
            tones[j] ?? (c.enabled === false ? 'muted' : c.state === undefined ? 'unknown' : 'ok'),
        })),
      ),
    ),
    tables: [table],
  }
}

export function errorsView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { findings, facts } = sys.analysis
  const { alerts, alertsHistory, stability: s } = facts
  // Without the section there is no data: unknown, never a green 0.
  const hasAlerts = findSubsection(sys.history.latest, 'Current Alerts') !== undefined
  const known = (v: number | undefined): Tone => (v === undefined ? 'unknown' : 'primary')
  return {
    ...detailView(
      sys,
      i,
      'errors',
      hasAlerts ? t('deck.title.errors', { count: alerts.length }) : undefined,
      t('health.errors.title'),
    ),
    tiles: [
      {
        label: t('health.errors.tile.active'),
        value: hasAlerts ? String(alerts.length) : t('common.notAvailable'),
        tone: levelOf(findings, /^alerts\.active$/, hasAlerts),
      },
      {
        label: t('health.errors.tile.history'),
        value: String(alertsHistory.length),
        tone: 'primary',
      },
      {
        label: t('health.errors.tile.reboots'),
        value: fmt.num(s.reboots),
        tone: known(s.reboots),
      },
      {
        label: t('health.errors.tile.crashes'),
        value: fmt.num(s.crashesSinceBoot),
        tone: levelOf(findings, /^stability\.crash$/, s.crashesSinceBoot !== undefined),
      },
    ],
    charts: hasAlerts
      ? chartOf(ring(alerts.map((a) => ({ label: a.severity, tone: severityTone(a.severity) }))))
      : [],
    facts: [
      { label: t('health.errors.fact.crashesLifetime'), value: fmt.num(s.crashesLifetime) },
      { label: t('health.errors.fact.kernel'), value: String(s.kernelErrorLines.length) },
      { label: t('health.errors.fact.pci'), value: String(s.pciErrorLines.length) },
    ],
    tables: [
      {
        headers: cols(t, 'errors', ['id', 'severity', 'class', 'object', 'message']),
        rows: alerts.map((a) => [a.id, a.severity, a.class, a.object, a.message]),
        tones: alerts.map((a) => subjectTone(findings, ['alerts.active'], a.id)),
        sheet: 'Alerts',
      },
    ],
  }
}

export function hardwareView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { findings, facts } = sys.analysis
  const { enclosures, ports, diskStates: d, nvram } = facts
  const slices: { label: string; value: number | undefined; tone: Tone }[] = [
    { label: t('deck.chart.inUse'), value: d?.inUse, tone: 'accent' },
    { label: t('deck.chart.spare'), value: d?.spare, tone: 'muted' },
    { label: t('deck.chart.failed'), value: d?.failed, tone: 'red' },
  ]
  const known = slices.flatMap((s) => (s.value === undefined ? [] : [{ ...s, value: s.value }]))
  const flagged = ['network.drops', 'network.linkDown', 'network.mtu']
  return {
    ...detailView(
      sys,
      i,
      'hardware',
      d?.total === undefined || d.failed === undefined
        ? undefined
        : t('deck.title.hardware', { failed: d.failed, total: d.total }),
      t('health.hardware.title'),
    ),
    charts: known.length ? [{ kind: 'doughnut', slices: known }] : [],
    facts: [
      { label: t('health.hardware.fact.total'), value: fmt.num(d?.total) },
      ...(d?.failed === undefined
        ? []
        : [
            {
              label: t('health.hardware.fact.failed'),
              value: fmt.num(d.failed),
              tone: subjectTone(findings, ['disk.failed'], 'system'),
            },
          ]),
      {
        label: t('health.hardware.fact.nvram'),
        value: na(t, nvram?.errorsLine),
        tone: subjectTone(findings, ['hardware.nvram'], 'nvram'),
      },
      {
        label: t('health.hardware.fact.batteries'),
        value: nvram?.batteryStatuses.join(', ') || t('common.notAvailable'),
      },
    ],
    tables: [
      {
        headers: cols(t, 'hardware', ['id', 'model', 'serial', 'state', 'capacity']),
        rows: enclosures.map((e) => [e.id, e.model, e.serial, e.state, e.capacity]),
        sheet: 'Enclosures',
      },
      {
        headers: cols(t, 'hardware', ['name', 'speed', 'link', 'mtu']),
        rows: ports.map((p) => [
          p.name,
          na(t, p.speed),
          p.linkUp === undefined
            ? t('common.notAvailable')
            : t(p.linkUp ? 'health.hardware.up' : 'health.hardware.down'),
          na(t, p.mtu),
        ]),
        tones: ports.map((p) => subjectTone(findings, flagged, p.name)),
        sheet: 'Ports',
      },
    ],
  }
}

export function securityView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t, fmt } = ctx
  const { findings, facts } = sys.analysis
  const { certificates, security: sec, ntp } = facts
  const items = findings.filter(
    (f) => f.ruleId.startsWith('security.') || f.ruleId === 'time.ntp',
  ).length
  const tone = (rule: string) => subjectTone(findings, [rule], 'system')
  const drawn = certificates
    .flatMap((c) => {
      const days = c.validUntil ? daysUntil(c.validUntil, ctx.now) : Number.NaN
      return Number.isNaN(days) ? [] : [{ c, days }]
    })
    .sort((a, b) => a.days - b.days)
    .slice(0, MAX_CERTS)
  const notDrawn = certificates.length - drawn.length
  return {
    ...detailView(
      sys,
      i,
      'security',
      t('deck.title.security', { count: items }),
      t('health.security.title'),
    ),
    charts: drawn.length
      ? [
          {
            kind: 'bar',
            horizontal: true,
            categories: drawn.map(
              ({ c, days }) =>
                (c.subject || c.kind) + (days < 0 ? t('health.security.expired') : ''),
            ),
            series: [
              {
                name: t('health.security.chart.days'),
                values: drawn.map(({ days }) => Math.max(0, days)),
                tone: 'ok',
                tones: drawn.map(
                  ({ c }) =>
                    subjectTone(findings, ['security.certificate'], c.subject || c.kind) ?? 'ok',
                ),
              },
            ],
            axis: t('health.security.chart.days'),
          },
        ]
      : [],
    facts: [
      { label: t('health.security.fact.ntp'), value: yn(t, ntp?.enabled), tone: tone('time.ntp') },
      { label: t('health.security.fact.ntpServer'), value: na(t, ntp?.lastSyncServer) },
      {
        label: t('health.security.fact.tls'),
        value: na(t, sec.tlsVersion),
        tone: tone('security.tls'),
      },
      {
        label: t('health.security.fact.mfa'),
        value: yn(t, sec.mfaEnforced),
        tone: tone('security.mfa'),
      },
      {
        label: t('health.security.fact.services'),
        value: sec.servicesEnabled.join(', ') || t('common.notAvailable'),
        tone: tone('security.insecureServices'),
      },
    ],
    tables: [
      {
        headers: cols(t, 'security', ['kind', 'subject', 'validUntil']),
        rows: certificates.map((c) => [c.kind, c.subject, fmt.date(c.validUntil)]),
        tones: certificates.map((c) =>
          subjectTone(findings, ['security.certificate'], c.subject || c.kind),
        ),
        sheet: 'Certificates',
      },
    ],
    notes: notDrawn ? [t('health.security.notDrawn', { count: notDrawn })] : [],
  }
}

export function attentionView(sys: SystemDeckData, ctx: SlideCtx, i: number): View {
  const { t } = ctx
  const findings: Finding[] = CATEGORIES.flatMap((c) =>
    sys.analysis.findings.filter((f) => f.category === c),
  )
  const present = RULES.filter((r) => findings.some((f) => f.ruleId === r.id))
  return {
    ...detailView(
      sys,
      i,
      'attention',
      t('deck.title.attention', {
        red: countLevel(findings, 'red'),
        orange: countLevel(findings, 'orange'),
      }),
      t('health.attention.title'),
    ),
    charts: chartOf(
      ring(findings.map((f) => ({ label: t(`health.level.${f.level}`), tone: f.level }))),
    ),
    tables: [
      {
        headers: cols(t, 'attention', ['level', 'category', 'rule', 'subject', 'value', 'source']),
        rows: findings.map((f) => [
          t(`health.level.${f.level}`),
          t(`rules.category.${f.category}`),
          t(`rules.${f.ruleId}.label`),
          f.subject,
          f.value,
          f.source,
        ]),
        tones: findings.map((f) => f.level),
        sheet: 'Attention',
      },
      ...(present.length
        ? [
            {
              headers: [t('health.attention.col.rule'), t('health.attention.legend')],
              rows: present.map((r) => [t(`rules.${r.id}.label`), t(`rules.${r.id}.condition`)]),
              sheet: 'Attention',
            },
          ]
        : []),
    ],
  }
}
