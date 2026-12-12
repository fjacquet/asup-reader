import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { countLevel, emptyView, levelOf, statusWord, systemLevel, worstLevel } from './helpers'
import type { DetailKey } from './keys'
import type { Tile, Tone, View, ViewBuilder } from './types'

const TOP_FINDINGS = 3

const byLevel = (a: Finding, b: Finding) => Number(b.level === 'red') - Number(a.level === 'red')

export const summaryView: ViewBuilder = (sys: SystemDeckData, { t, fmt }: SlideCtx, i): View => {
  const { facts, findings, projection } = sys.analysis
  const id = sys.history.latest.identity
  const worst = worstLevel(findings)
  const unknown = t('deck.status.unknown')
  const alertsKnown = !sys.fifer?.notProvided.includes('alerts')

  const replFailed = findings.filter((f) => f.ruleId === 'replication.state').length
  const withLock = facts.mtrees.filter((m) => m.retentionLockEnabled !== undefined)
  const locked = withLock.filter((m) => m.retentionLockEnabled).length
  const d = facts.diskStates
  const hwKnown = d?.failed !== undefined && d.total !== undefined
  const factor = facts.compression?.totalFactor
  const enc = facts.security.encryptionEnabled
  const tile = (key: string, detail: DetailKey, tone: Tone, value: string): Tile => ({
    label: t(`deck.summary.tile.${key}`),
    value,
    tone,
    link: `s${i}-${detail}`,
  })
  const top = [...findings].sort(byLevel).slice(0, TOP_FINDINGS)

  return {
    ...emptyView(
      `s${i}-summary`,
      'summary',
      t('deck.summary.title', { host: id.hostname, status: statusWord(t, systemLevel(sys)) }),
    ),
    subtitle: t('deck.summary.subtitle', {
      model: id.model,
      ddos: id.ddosVersion,
      date: fmt.date(id.generatedOn),
    }),
    tiles: [
      tile(
        'capacity',
        'capacityNow',
        levelOf(findings, /^capacity\.(used|projection|license)$/, !!facts.capacity),
        facts.capacity ? fmt.pct(facts.capacity.usedPct) : unknown,
      ),
      tile(
        'compression',
        'value',
        levelOf(findings, /^reduction\.mtree$/, factor !== undefined),
        factor !== undefined ? fmt.factor(factor) : unknown,
      ),
      tile(
        'alerts',
        'attention',
        alertsKnown ? worst : 'unknown',
        alertsKnown
          ? t('deck.summary.value.alerts', {
              red: countLevel(findings, 'red'),
              orange: countLevel(findings, 'orange'),
            })
          : t('fifer.notProvided.value'),
      ),
      tile(
        'hardware',
        'hardware',
        levelOf(findings, /^(disk\.|hardware\.nvram$|network\.)/, hwKnown),
        d && hwKnown
          ? t('deck.summary.value.disks', { failed: fmt.num(d.failed), total: fmt.num(d.total) })
          : unknown,
      ),
      tile(
        'replication',
        'replication',
        levelOf(findings, /^replication\./, facts.replication.length > 0),
        facts.replication.length
          ? t('deck.summary.value.contexts', { error: replFailed, total: facts.replication.length })
          : t('deck.summary.noneConfigured'),
      ),
      tile(
        'security',
        'cyber',
        // Retention lock is an optional feature: a fact, never a finding. No lock at all keeps the
        // tile neutral (grey) so a green bar never sits next to "0 / N".
        withLock.length > 0 && locked === 0
          ? 'unknown'
          : levelOf(findings, /^(security\.|time\.ntp$)/, withLock.length > 0 || enc !== undefined),
        withLock.length
          ? t('deck.summary.value.locks', { locked, total: withLock.length })
          : enc !== undefined
            ? t('deck.summary.encryption', { state: t(enc ? 'common.yes' : 'common.no') })
            : unknown,
      ),
    ],
    tables: top.length
      ? [
          {
            title: t('deck.summary.topFindings'),
            headers: ['level', 'rule', 'subject', 'value'].map((c) =>
              t(`health.attention.col.${c}`),
            ),
            rows: top.map((f) => [
              t(`health.level.${f.level}`),
              t(`rules.${f.ruleId}.label`),
              f.subject,
              f.value,
            ]),
            tones: top.map((f) => f.level),
          },
        ]
      : [],
    text: top.length ? [] : [t('deck.summary.noFindings')],
    notes: projection?.dateFull
      ? [t('deck.title.trendFull', { date: fmt.date(projection.dateFull) })]
      : [],
  }
}
