import { statusWord, worstLevel } from '@engines/views/helpers'
import { type DetailKey, detailOffset } from '@engines/views/keys'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Finding, FindingLevel } from '@/types/facts'
import { addStatusTile, levelColor } from '../layout'
import { addTitledSlide } from '../primitives'
import { FONT, LEVEL_COLOR, THEME } from '../theme'

const TOP_FINDINGS = 3

/** Worst level of findings whose ruleId matches; undefined (grey) when there is no underlying data. */
const levelOf = (
  sys: SystemDeckData,
  ruleMatcher: RegExp,
  known: boolean,
): FindingLevel | 'ok' | undefined =>
  known ? worstLevel(sys.analysis.findings.filter((f) => ruleMatcher.test(f.ruleId))) : undefined

const byLevel = (a: Finding, b: Finding) => Number(b.level === 'red') - Number(a.level === 'red')

export function addSummarySlide(pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const { facts, findings, projection } = sys.analysis
  const id = sys.history.latest.identity
  const worst = worstLevel(findings)
  const slide = addTitledSlide(
    pptx,
    t('deck.summary.title', { host: id.hostname, status: statusWord(t, worst) }),
    t('deck.summary.subtitle', {
      model: id.model,
      ddos: id.ddosVersion,
      date: fmt.date(id.generatedOn),
    }),
  )
  // pptxgenjs does not type `slides`; the new slide's 1-based number is the slide count.
  const num = (pptx as unknown as { slides: unknown[] }).slides.length
  const unknown = t('deck.status.unknown')

  const replFailed = findings.filter((f) => f.ruleId === 'replication.state').length
  const withLock = facts.mtrees.filter((m) => m.retentionLockEnabled !== undefined)
  const locked = withLock.filter((m) => m.retentionLockEnabled).length
  const d = facts.diskStates
  const hwKnown = d?.failed !== undefined && d.total !== undefined
  const factor = facts.compression?.totalFactor
  const enc = facts.security.encryptionEnabled
  const count = (l: FindingLevel) => findings.filter((f) => f.level === l).length
  const tiles: { key: string; detail: DetailKey; level?: FindingLevel | 'ok'; value: string }[] = [
    {
      key: 'capacity',
      detail: 'capacityNow',
      level: levelOf(sys, /^capacity\.(used|projection|license)$/, !!facts.capacity),
      value: facts.capacity ? fmt.pct(facts.capacity.usedPct) : unknown,
    },
    {
      key: 'compression',
      detail: 'value',
      level: levelOf(sys, /^reduction\.mtree$/, factor !== undefined),
      value: factor !== undefined ? fmt.factor(factor) : unknown,
    },
    {
      key: 'alerts',
      detail: 'attention',
      level: worst,
      value: t('deck.summary.value.alerts', { red: count('red'), orange: count('orange') }),
    },
    {
      key: 'hardware',
      detail: 'hardware',
      level: levelOf(sys, /^(disk\.|hardware\.nvram$|network\.)/, hwKnown),
      value:
        d && hwKnown
          ? t('deck.summary.value.disks', { failed: fmt.num(d.failed), total: fmt.num(d.total) })
          : unknown,
    },
    {
      key: 'replication',
      detail: 'replication',
      level: levelOf(sys, /^replication\./, facts.replication.length > 0),
      value: facts.replication.length
        ? t('deck.summary.value.contexts', { error: replFailed, total: facts.replication.length })
        : t('deck.summary.noneConfigured'),
    },
    {
      key: 'security',
      detail: 'cyber',
      // Retention lock is an optional feature: a fact, never a finding. No lock at all keeps the
      // tile neutral (grey) so a green bar never sits next to "0 / N".
      level:
        withLock.length > 0 && locked === 0
          ? undefined
          : levelOf(sys, /^(security\.|time\.ntp$)/, withLock.length > 0 || enc !== undefined),
      value: withLock.length
        ? t('deck.summary.value.locks', { locked, total: withLock.length })
        : enc !== undefined
          ? t('deck.summary.encryption', { state: t(enc ? 'common.yes' : 'common.no') })
          : unknown,
    },
  ]
  for (const [i, tile] of tiles.entries())
    addStatusTile(slide, {
      x: 0.5 + (i % 3) * 4.19,
      y: 1.6 + Math.floor(i / 3) * 1.75,
      w: 3.95,
      h: 1.5,
      color: levelColor(tile.level),
      value: tile.value,
      label: t(`deck.summary.tile.${tile.key}`),
      link: num + detailOffset(tile.detail),
    })

  slide.addText(t('deck.summary.topFindings'), {
    x: 0.5,
    y: 5.15,
    w: 12.33,
    h: 0.35,
    fontFace: FONT,
    fontSize: 14,
    bold: true,
    color: THEME.navy,
  })
  const top = [...findings].sort(byLevel).slice(0, TOP_FINDINGS)
  if (top.length === 0)
    slide.addText(t('deck.summary.noFindings'), {
      x: 0.5,
      y: 5.55,
      w: 12.33,
      h: 0.35,
      fontFace: FONT,
      fontSize: 13,
      color: THEME.grey,
    })
  for (const [i, f] of top.entries()) {
    const y = 5.55 + i * 0.36
    slide.addShape('ellipse', {
      x: 0.55,
      y: y + 0.09,
      w: 0.17,
      h: 0.17,
      fill: { color: LEVEL_COLOR[f.level] },
    })
    slide.addText(`${t(`rules.${f.ruleId}.label`)} · ${f.subject} · ${f.value}`, {
      x: 0.85,
      y,
      w: 11.98,
      h: 0.35,
      fontFace: FONT,
      fontSize: 13,
      color: THEME.darkText,
      valign: 'middle',
    })
  }
  if (projection?.dateFull)
    slide.addText(t('deck.title.trendFull', { date: fmt.date(projection.dateFull) }), {
      x: 0.5,
      y: 6.7,
      w: 12.33,
      h: 0.35,
      fontFace: FONT,
      fontSize: 13,
      italic: true,
      color: THEME.grey,
    })
}
