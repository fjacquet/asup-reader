import { makeFmt } from '@engines/export/format'
import type { DeckInput, SlideCtx, Translate } from '@/types/deck'
import { annexViews } from './annex'
import { capacityNowView, capacityTrendView, diskPerfView, fileAgeView, perfView } from './capacity'
import { ddboostView } from './ddboost'
import { concernsView, cveView, fiferView } from './fifer'
import { fleetAttentionView, fleetView, titleView } from './fleet'
import { attentionView, errorsView, hardwareView, replicationView, securityView } from './health'
import { dropEmptyColumns, toneKey } from './helpers'
import { historyView } from './history'
import { type DetailKey, detailKeys } from './keys'
import { applyNotProvided } from './notProvided'
import { immutabilityView, protectionView, replicationDetailView } from './resilience'
import { enclosureView, networkTopologyView, storageTrendView } from './storage'
import { summaryView } from './summary'
import type { View, ViewBuilder } from './types'
import { cyberView, identityView, mtreeView, valueView } from './value'

const DETAIL_VIEWS: Record<DetailKey, ViewBuilder> = {
  identity: identityView,
  value: valueView,
  protection: protectionView,
  replicationDetail: replicationDetailView,
  immutability: immutabilityView,
  mtree: mtreeView,
  cyber: cyberView,
  capacityNow: capacityNowView,
  capacityTrend: capacityTrendView,
  fileAge: fileAgeView,
  perf: perfView,
  diskPerf: diskPerfView,
  replication: replicationView,
  errors: errorsView,
  hardware: hardwareView,
  storageTrend: storageTrendView,
  enclosure: enclosureView,
  networkTopology: networkTopologyView,
  ddboost: ddboostView,
  security: securityView,
  history: historyView,
  attention: attentionView,
  fifer: fiferView,
  concerns: concernsView,
  cve: cveView,
}

/** Every view of the deck, in slide order. The only place that builds the ctx. */
export function buildViews(input: DeckInput, t: Translate): View[] {
  const ctx: SlideCtx = {
    t,
    fmt: makeFmt(input.lang, t, input.units),
    lang: input.lang,
    now: input.now,
  }
  const views = [
    titleView(input, ctx),
    ...(input.systems.length > 1 ? [fleetView(input, ctx), fleetAttentionView(input, ctx)] : []),
    ...input.systems.flatMap((sys, i) => [
      summaryView(sys, ctx, i),
      ...detailKeys(sys).map((k) => applyNotProvided(DETAIL_VIEWS[k](sys, ctx, i), sys, t)),
    ]),
    ...(input.annex ? input.systems.flatMap((sys, i) => annexViews(sys, ctx, i)) : []),
  ]
  return views.map((v) => ({
    ...v,
    // A tab pointer for a table with no row would send the reader to nothing.
    charts: v.charts.map((c) =>
      c.kind === 'lights' && !c.legend
        ? {
            ...c,
            legend: toneKey(
              t,
              c.rows.flatMap((r) => r.cells),
            ),
          }
        : c,
    ),
    tables: v.tables
      .filter((x) => x.rows.length > 0 || !x.sheet)
      .map((x) => dropEmptyColumns(x, t('common.notAvailable'))),
  }))
}

/** 1-based slide number of a view id; undefined when the id is not in the deck. */
export const slideOf =
  (views: View[]) =>
  (id: string): number | undefined => {
    const n = views.findIndex((v) => v.id === id)
    return n < 0 ? undefined : n + 1
  }
