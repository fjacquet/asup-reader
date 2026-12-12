import type { AsupIdentity } from '@/types/asup'

/** Sheet name to rows, header row first, every cell String()-ed. */
export type Sheets = Record<string, string[][]>

export interface FiferExport {
  fileName: string
  identity: AsupIdentity
  sheets: Sheets
}

export type NotProvidedTopic = 'disks' | 'enclosures' | 'perf' | 'alerts' | 'stability' | 'nvram'

export interface Concern {
  category: string
  focus: string
  severity: string
  deduction?: number
  concern: string
  details: string
}

export interface Cve {
  id: string
  cvss?: number
  severity: string
  published: string
  summary: string
  url: string
}

export interface FiferScores {
  security?: number
  operations?: number
  configuration?: number
  risk?: number
}

/** Dates are ISO YYYY-MM-DD. */
export interface FiferLifecycle {
  modelEndOfSupport?: string
  ddosEndOfSupport?: string
  contractStart?: string
  contractEnd?: string
}

export interface TrendPoint {
  date: string
  usedTB: number
  sizeTB: number
  projectedTB?: number
}

export interface FiferExtras {
  customer?: string
  scores: FiferScores
  concerns: Concern[]
  cves: Cve[]
  lifecycle: FiferLifecycle
  trend: TrendPoint[]
  notProvided: NotProvidedTopic[]
}
