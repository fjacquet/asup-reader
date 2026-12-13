import type { SlideCtx, SystemDeckData } from '@/types/deck'
import type { Finding } from '@/types/facts'
import { emptyView, findingValue, statusWord, systemLevel } from './helpers'
import { themeTiles } from './themes'
import type { View, ViewBuilder } from './types'

const TOP_FINDINGS = 3

const byLevel = (a: Finding, b: Finding) => Number(b.level === 'red') - Number(a.level === 'red')

export const summaryView: ViewBuilder = (sys: SystemDeckData, ctx: SlideCtx, i): View => {
  const { t, fmt } = ctx
  const { findings, projection } = sys.analysis
  const id = sys.history.latest.identity
  const tiles = themeTiles(sys, ctx, i)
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
    charts: [
      { kind: 'lights', cols: tiles.map((x) => x.label), rows: [{ label: '', cells: tiles }] },
    ],
    text: top.length
      ? top.map(
          (f) =>
            `${t(`health.level.${f.level}`)} · ${t(`rules.${f.ruleId}.label`)} — ${f.subject} (${findingValue(f, fmt)})`,
        )
      : [t('deck.summary.noFindings')],
    notes: projection?.dateFull
      ? [t('deck.title.trendFull', { date: fmt.date(projection.dateFull) })]
      : [],
  }
}
