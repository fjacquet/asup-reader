import type { SystemDeckData } from '@/types/deck'

export const DETAIL_KEYS = [
  'identity',
  'value',
  'protection',
  'replicationDetail',
  'immutability',
  'mtree',
  'cyber',
  'capacityNow',
  'capacityTrend',
  'fileAge',
  'perf',
  'diskPerf',
  'replication',
  'errors',
  'hardware',
  'storageTrend',
  'enclosure',
  'networkTopology',
  'ddboost',
  'security',
  'history',
  'attention',
] as const

export const FIFER_KEYS = ['fifer', 'concerns', 'cve'] as const

export type DetailKey = (typeof DETAIL_KEYS)[number] | (typeof FIFER_KEYS)[number]

/** Detail views of a system; a fifer export adds its own three right after identity. */
export const detailKeys = (sys: SystemDeckData): readonly DetailKey[] =>
  sys.fifer ? ['identity', ...FIFER_KEYS, ...DETAIL_KEYS.slice(1)] : DETAIL_KEYS
