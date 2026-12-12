import { makeFmt } from '@engines/export/format'
import type { DeckInput, SlideCtx, SystemDeckData, Translate } from '@/types/deck'
import { capacityNowView, capacityTrendView, diskPerfView, perfView } from './capacity'
import { fleetAttentionView, fleetView, titleView } from './fleet'
import { attentionView, errorsView, hardwareView, replicationView, securityView } from './health'
import { dropEmptyColumns } from './helpers'
import { DETAIL_KEYS, type DetailKey } from './keys'
import { summaryView } from './summary'
import type { View, ViewBuilder } from './types'
import { cyberView, identityView, mtreeView, valueView } from './value'

const DETAIL_VIEWS: Record<DetailKey, ViewBuilder> = {
  identity: identityView,
  value: valueView,
  mtree: mtreeView,
  cyber: cyberView,
  capacityNow: capacityNowView,
  capacityTrend: capacityTrendView,
  perf: perfView,
  diskPerf: diskPerfView,
  replication: replicationView,
  errors: errorsView,
  hardware: hardwareView,
  security: securityView,
  attention: attentionView,
}

// Replaced by the real annex builders in T6.
const annexViews = (_sys: SystemDeckData, _ctx: SlideCtx, _i: number): View[] => []

/** Every view of the deck, in slide order. The only place that builds the ctx. */
export function buildViews(input: DeckInput, t: Translate): View[] {
  const ctx: SlideCtx = { t, fmt: makeFmt(input.lang, t), lang: input.lang, now: input.now }
  const views = [
    titleView(input, ctx),
    ...(input.systems.length > 1 ? [fleetView(input, ctx), fleetAttentionView(input, ctx)] : []),
    ...input.systems.flatMap((sys, i) => [
      summaryView(sys, ctx, i),
      ...DETAIL_KEYS.map((k) => DETAIL_VIEWS[k](sys, ctx, i)),
    ]),
    ...(input.annex ? input.systems.flatMap((sys, i) => annexViews(sys, ctx, i)) : []),
  ]
  return views.map((v) => ({
    ...v,
    tables: v.tables.map((x) => dropEmptyColumns(x, t('common.notAvailable'))),
  }))
}

/** 1-based slide number of a view id; undefined when the id is not in the deck. */
export const slideOf =
  (views: View[]) =>
  (id: string): number | undefined => {
    const n = views.findIndex((v) => v.id === id)
    return n < 0 ? undefined : n + 1
  }
