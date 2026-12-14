import type { FiferExport } from './fifer'
export interface Table {
  columns: string[]
  rows: string[][]
}
export interface Subsection {
  title: string
  lines: string[]
  tables: Table[]
}
export interface Section {
  name: string
  startLine: number
  lines: string[]
  subsections: Subsection[]
}
export interface ParseWarning {
  section?: string
  message: string
}
export interface AsupIdentity {
  serial: string
  chassisSerial?: string
  serviceTag?: string
  model: string
  ddosVersion: string
  hostname: string
  timeZone?: string
  generatedEpoch: number
  generatedOn: string
  haEnabled: boolean
  uptime?: string
}
export interface AsupSnapshot {
  fileName: string
  preamble: Record<string, string>
  identity: AsupIdentity
  sections: Section[]
  warnings: ParseWarning[]
}
export interface SnapshotDigest {
  date: string
  epoch: number
  version: string
  uptimeDays?: number
  sizeGiB?: number
  usedGiB?: number
  totalFactor?: number
  /** Undefined when the snapshot has no alerts section: unknown, not zero. */
  alertCount?: number
  mtrees: { path: string; sizeGiB?: number; factor7d?: number }[]
  replLag: { ctx: number; lagHours?: number }[]
  reallocated: { disk: string; sectors: number }[]
  consumption: {
    weekly: { date: string; availableGiB: number }[]
    daily: { date: string; availableGiB: number }[]
  }
}
export interface SystemHistory {
  serial: string
  digests: SnapshotDigest[]
  latest: AsupSnapshot
}
export interface FailedFile {
  file: string
  reason: 'not-asup' | 'no-identity' | 'unreadable'
  detail?: string
}
export interface IngestResult {
  systems: SystemHistory[]
  fifer: FiferExport[]
  failedFiles: FailedFile[]
}
