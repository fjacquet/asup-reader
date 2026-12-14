import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { countLevel, levelOf, worstLevel } from './helpers'
import type { DetailKey } from './keys'
import type { Tile, Tone } from './types'

const THEMES = ['capacity', 'compression', 'alerts', 'hardware', 'replication', 'security']
export const themeCols = (t: SlideCtx['t']): string[] =>
  THEMES.map((k) => t(`deck.summary.tile.${k}`))

/** The six theme tiles (capacity .. security) of one system, in column order. */
export const themeTiles = (sys: SystemDeckData, { t, fmt }: SlideCtx, i: number): Tile[] => {
  const { facts, findings } = sys.analysis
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
  // Lag is read from the newest detail row of each context; none known means unknown, not fine.
  const lagKnown = (facts.replicationDetail?.rows ?? []).some((r) => r.lagHours !== undefined)
  const replLevel = levelOf(findings, /^replication\./, facts.replication.length > 0)
  const secLevel = levelOf(
    findings,
    /^(security\.|time\.ntp$|protection\.unprotectedMtree$|immutability\.none$)/,
    withLock.length > 0 ||
      enc !== undefined ||
      findings.some((f) => /^(protection|immutability)\./.test(f.ruleId)),
  )
  const tile = (key: string, detail: DetailKey, tone: Tone, value: string): Tile => ({
    label: t(`deck.summary.tile.${key}`),
    value,
    tone,
    link: `s${i}-${detail}`,
  })
  return [
    tile(
      'capacity',
      'capacityNow',
      levelOf(findings, /^capacity\.(used|projection|license|cleaningBehind)$/, !!facts.capacity),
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
      replLevel === 'ok' && !lagKnown ? 'unknown' : replLevel,
      facts.replication.length
        ? t('deck.summary.value.contexts', { error: replFailed, total: facts.replication.length })
        : t('deck.summary.noneConfigured'),
    ),
    tile(
      'security',
      'cyber',
      // Retention lock is an optional feature: a fact, never a finding. No lock at all keeps the
      // tile neutral (grey) so a green bar never sits next to "0 / N".
      withLock.length > 0 && locked === 0 && (secLevel === 'ok' || secLevel === 'unknown')
        ? 'unknown'
        : secLevel,
      withLock.length
        ? t('deck.summary.value.locks', { locked, total: withLock.length })
        : enc !== undefined
          ? t('deck.summary.encryption', { state: t(enc ? 'common.yes' : 'common.no') })
          : unknown,
    ),
  ]
}
