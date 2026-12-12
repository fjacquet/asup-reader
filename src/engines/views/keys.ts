import type { SystemDeckData } from '@/types/deck'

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

export const FIFER_KEYS = ['fifer', 'cve'] as const

export type DetailKey = (typeof DETAIL_KEYS)[number] | (typeof FIFER_KEYS)[number]

/** Detail views of a system; a fifer export adds its own two right after identity. */
export const detailKeys = (sys: SystemDeckData): readonly DetailKey[] =>
  sys.fifer ? ['identity', ...FIFER_KEYS, ...DETAIL_KEYS.slice(1)] : DETAIL_KEYS
