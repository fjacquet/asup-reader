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
