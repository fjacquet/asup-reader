export const DETAIL_KEYS = [
  'identity',
  'value',
  'mtree',
  'cyber',
  'capacityNow',
  'capacityTrend',
  'perf',
  'diskPerf',
  'replication',
  'errors',
  'hardware',
  'security',
  'attention',
] as const

export type DetailKey = (typeof DETAIL_KEYS)[number]

/** Slide offset of a detail slide from its system's summary slide. */
export const detailOffset = (k: DetailKey): number => 1 + DETAIL_KEYS.indexOf(k)
