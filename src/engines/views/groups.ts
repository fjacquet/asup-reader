import type { DetailKey } from './keys'
import type { View } from './types'

export const GROUPS = [
  'overview',
  'health',
  'capacity',
  'workloads',
  'security',
  'hardware',
] as const
export type Group = (typeof GROUPS)[number]

/** Total over DetailKey: a new key fails typecheck until it is placed. */
export const groupOf: Record<DetailKey, Group> = {
  identity: 'overview',
  value: 'overview',
  attention: 'overview',
  fifer: 'overview',
  errors: 'health',
  diskPerf: 'health',
  history: 'health',
  replication: 'health',
  replicationDetail: 'health',
  concerns: 'health',
  capacityNow: 'capacity',
  capacityTrend: 'capacity',
  storageTrend: 'capacity',
  mtree: 'capacity',
  fileAge: 'capacity',
  perf: 'workloads',
  security: 'security',
  cyber: 'security',
  immutability: 'security',
  protection: 'security',
  cve: 'security',
  hardware: 'hardware',
  enclosure: 'hardware',
  networkTopology: 'hardware',
  ddboost: 'workloads',
}

const OUT = new Set(['title', 'fleet', 'fleetAttention', 'annex'])

/** One system's summary and detail views split by group, in GROUPS order, empty groups dropped. */
export function groupSystem(views: View[], sysIndex: number): { group: Group; views: View[] }[] {
  const mine = views.filter((x) => x.id.startsWith(`s${sysIndex}-`) && !OUT.has(x.kind))
  const of = (x: View): Group => (x.kind === 'summary' ? 'overview' : groupOf[x.kind as DetailKey])
  return GROUPS.map((group) => ({ group, views: mine.filter((x) => of(x) === group) })).filter(
    (g) => g.views.length > 0,
  )
}
