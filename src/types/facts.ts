export interface CapacityNow {
  sizeGiB: number
  usedGiB: number
  availGiB: number
  usedPct: number
  cleanableGiB?: number
  preCompGiB?: number
}
export interface CompWindow {
  preCompGiB?: number
  postCompGiB?: number
  globalFactor?: number
  localFactor?: number
  totalFactor?: number
}
export interface Compression {
  preCompGiB?: number
  postCompGiB?: number
  totalFactor?: number
  reductionPct?: number
  last24h?: CompWindow
  last7d?: CompWindow
}
export interface Availability {
  since?: string
  systemPct?: number
  systemExclControlledPct?: number
  fsPct?: number
  fsExclControlledPct?: number
}
export interface ConsumptionPoint {
  date: string
  availableGiB: number
  consumedGiB: number
  dataGiB: number
  replGiB: number
  ovhdGiB: number
  cleanedGiB: number
}
export interface LicenseEntry {
  feature: string
  capacity: string
  type: string
  state: string
  expiration: string
}
export interface Licenses {
  activeTierTiB?: number
  entries: LicenseEntry[]
}
export interface Mtree {
  path: string
  preCompGiB?: number
  status?: string
  retentionLock?: string
  retentionLockEnabled?: boolean
  snapshots?: { total: number; notExpired: number; expired: number }
  comp24h?: CompWindow
  comp7d?: CompWindow
  quotaSet?: boolean
  /** true/false when the join is decisive, 'unknown' when it cannot be told, undefined without replication data. */
  replicated?: boolean | 'unknown'
  lockMode?: 'governance' | 'compliance' | 'none'
}
export interface Alert {
  id: string
  postTime: string
  severity: string
  class: string
  object: string
  message: string
  code?: string
}
export interface DiskStates {
  inUse?: number
  spare?: number
  failed?: number
  total?: number
}
export interface Disk {
  id: string
  slot?: string
  model?: string
  firmware?: string
  serial?: string
  capacity?: string
  type?: string
  reallocatedSectors?: number
  temperatureC?: number
  latencyMs?: number
  busyPct?: number
  failureCount?: number
}
export interface Enclosure {
  id: string
  model: string
  serial: string
  state: string
  capacity: string
  fans?: { ok: number; total: number }
  psus?: { ok: number; total: number }
  maxTempC?: number
  controllers?: { name: string; status: string }[]
  sasErrors?: number
}
export interface DiskFailure {
  time: string
  disk: string
  encSerial: string
  diskSerial: string
}
export interface NetworkTopology {
  aggregates: { name: string; members: string[]; mode?: string }[]
  failovers?: { name: string; members: string[] }[]
  neighbors: { port: string; sysName?: string; remotePort?: string }[]
}
export interface FileAge {
  totalFiles?: number
  buckets: { age: string; files: number; spaceGiB: number }[]
}
export interface Cleaning {
  schedule?: string
  throttlePct?: number
}
export interface MemorySummary {
  totalMiB?: number
  availableMiB?: number
}
export interface Port {
  name: string
  speed?: string
  supportedSpeeds?: string
  linkUp?: boolean
  adminUp?: boolean
  state?: string
  mtu?: number
  rxPackets?: number
  txPackets?: number
  rxErrors?: number
  rxDropped?: number
  txErrors?: number
  txDropped?: number
}
export interface Route {
  gateway: string
  source: string
  interfaceAddress: string
}
export interface ReplicationContext {
  ctx: number
  mode?: string
  destination?: string
  connectionHost?: string
  enabled?: boolean
  encryption?: boolean
  state?: string
  error?: string
  connection?: string
}
export interface ReplicationDetail {
  throttle?: { scheduled?: boolean; limit: string }
  rows: {
    ctx: number
    date: string
    /** Row time HH:MM, to tell several rows of one day apart. */
    time?: string
    preCompKB?: number
    networkKB?: number
    syncAsOf?: string
    lagHours?: number
  }[]
}
export interface Immutability {
  governanceMtrees?: number
  complianceMtrees?: number
  complianceState?: string
  cloudTier?: boolean
}
export interface PerfSample {
  time: string
  readMBs: number
  writeMBs: number
  replNetInMBs: number
  replNetOutMBs: number
  replPreInMBs: number
  replPreOutMBs: number
  opsPerSec: number
}
export interface Certificate {
  kind: string
  subject: string
  validUntil?: string
}
export interface Security {
  encryptionEnabled?: boolean
  tlsVersion?: string
  mfaEnforced?: boolean
  ssoEnabled?: boolean
  servicesEnabled: string[]
  ddboostFileReplEncryption?: boolean
}
export interface Ntp {
  enabled?: boolean
  lastSyncServer?: string
}
export interface Stability {
  reboots?: number
  crashesLifetime?: number
  crashesSinceBoot?: number
  kernelErrorLines: string[]
  pciErrorLines: string[]
  recoveredReadErrors: { device: string; total: number }[]
}
export interface Nvram {
  errorsLine?: string
  batteryStatuses: string[]
}
export interface DdBoost {
  enabled?: boolean
  options: { name: string; value: string }[]
  storageUnits: { name: string; preCompGiB?: number; status?: string; user?: string }[]
  ifgroups: {
    name: string
    status?: string
    interfaces?: number
    clients?: number
    replication?: number
  }[]
  clients: { name: string; idle?: number; cpus?: number; memoryMiB?: number; plugin?: string }[]
  maxConnections?: number
}
export interface Facts {
  capacity?: CapacityNow
  compression?: Compression
  availability?: Availability
  consumptionDaily: ConsumptionPoint[]
  consumptionWeekly: ConsumptionPoint[]
  licenses?: Licenses
  mtrees: Mtree[]
  alerts: Alert[]
  alertsHistory: Alert[]
  diskStates?: DiskStates
  disks: Disk[]
  enclosures: Enclosure[]
  diskFailures?: DiskFailure[]
  network?: NetworkTopology
  fileAge?: FileAge
  cleaning?: Cleaning
  memory?: MemorySummary
  nvram?: Nvram
  ports: Port[]
  routes: Route[]
  replication: ReplicationContext[]
  replicationDetail?: ReplicationDetail
  immutability?: Immutability
  perf: PerfSample[]
  certificates: Certificate[]
  security: Security
  ntp?: Ntp
  stability: Stability
  ddboost?: DdBoost
}
export interface CapacityPoint {
  date: string
  usedGiB: number
  sizeGiB: number
  /** Size read from a real SERVER USAGE snapshot; backfilled rows use the first snapshot's size. */
  exact: boolean
}
export interface Projection {
  sizeGiB: number
  points: number
  fromDate: string
  toDate: string
  slopeGiBPerDay: number
  date80?: string
  date90?: string
  dateFull?: string
  expansions: { date: string; fromGiB: number; toGiB: number }[]
  windowDays: number
}
export type FindingLevel = 'orange' | 'red'
export type FindingCategory = 'security' | 'configuration' | 'operations'
export interface Finding {
  ruleId: string
  category: FindingCategory
  focus: string
  level: FindingLevel
  subject: string
  value: string
  /** Raw numbers of capacity.license, rendered unit-aware by views (value is the GiB/TiB fallback). */
  license?: { sizeGiB: number; tierGiB: number }
  source: string
}
export interface SystemAnalysis {
  facts: Facts
  capacitySeries: CapacityPoint[]
  projection?: Projection
  compressionTrend: { date: string; totalFactor: number }[]
  findings: Finding[]
}
