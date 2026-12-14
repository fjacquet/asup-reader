import type { FindingCategory } from '@/types/facts'

export const THRESHOLDS = {
  usedPctOrange: 80,
  usedPctRed: 90,
  projectionOrangeDays: 365,
  projectionRedDays: 182,
  projectionWindowDays: 90,
  expansionMinPct: 2,
  minTotalFactor: 2,
  tempOrangeC: 45,
  tempRedC: 55,
  dropsMax: 1000,
  dropsRatio: 0.0001,
  mtuAllowed: [1500, 9000],
  certOrangeDays: 90,
  certRedDays: 30,
  minTlsVersion: 1.2,
  nvramCleanPrefix: '0 memory (0 uncorrectable), 0 PCI, 0 controller',
  insecureServices: ['scp', 'telnet', 'ftp', 'http'],
  replLagOrangeH: 24,
  replLagRedH: 72,
  cleaningBehindPct: 15,
  sectorTrendWindowDays: 90,
  redAlertSeverities: ['CRITICAL', 'ALERT', 'EMERGENCY'],
} as const

export interface RuleMeta {
  id: string
  category: FindingCategory
  focus: string
  source: string
}

const r = (id: string, category: FindingCategory, focus: string, source: string): RuleMeta => ({
  id,
  category,
  focus,
  source,
})

export const RULES: RuleMeta[] = [
  r('capacity.used', 'operations', 'capacity', 'SERVER USAGE'),
  r('capacity.projection', 'operations', 'capacity', 'consumption tables'),
  r('capacity.license', 'operations', 'capacity', 'Licenses'),
  r('reduction.mtree', 'operations', 'data reduction', 'Mtree Show Compression'),
  r('replication.state', 'operations', 'replication', 'Replication Status'),
  r('replication.disabled', 'configuration', 'replication', 'Replication Status'),
  r('alerts.active', 'operations', 'alerts', 'Current Alerts'),
  r('disk.reallocated', 'operations', 'hardware', 'Disk Show Reliability-Data'),
  r('disk.failed', 'operations', 'hardware', 'Disk Status'),
  r('disk.temperature', 'operations', 'hardware', 'Disk Show Reliability-Data'),
  r('stability.crash', 'operations', 'stability', 'CRASH INFORMATION'),
  r('stability.kernel', 'operations', 'stability', 'KERNEL / PCI ERRORS'),
  r('stability.readErrors', 'operations', 'hardware', 'Disk Read Error History'),
  r('hardware.nvram', 'operations', 'hardware', 'NVRAM Status'),
  r('network.drops', 'operations', 'networking', 'Net Show Config'),
  r('network.linkDown', 'configuration', 'networking', 'Net Show Hardware'),
  r('network.mtu', 'configuration', 'networking', 'Net Show Config'),
  r('time.ntp', 'configuration', 'time', 'Ntp Status'),
  r(
    'protection.unprotectedMtree',
    'configuration',
    'protection',
    'Mtree List, Mtree Retention-lock Status, Snapshot List Summary, Replication Status',
  ),
  r('replication.lag', 'operations', 'replication', 'Replication Detailed History'),
  r('immutability.none', 'configuration', 'protection', 'RETENTION LOCK COMPLIANCE USAGE'),
  r(
    'network.singleSwitchAggregate',
    'configuration',
    'networking',
    'Net Aggregate Show, LLDP Information',
  ),
  r('disk.sectorTrend', 'operations', 'hardware', 'Disk Show Reliability-Data'),
  r('capacity.cleaningBehind', 'operations', 'capacity', 'SERVER USAGE'),
  r('security.encryption', 'security', 'encryption', 'Filesystem Encryption Status'),
  r(
    'security.ddboostReplEncryption',
    'security',
    'encryption',
    'DDBOOST File-Replication Option Show',
  ),
  r('security.mfa', 'security', 'authentication', 'REGISTRY'),
  r('security.insecureServices', 'security', 'attack surface', 'REGISTRY'),
  r('security.tls', 'security', 'crypto', 'Adminaccess Option Show'),
  r('security.certificate', 'security', 'certificates', 'Adminaccess Certificate Show'),
]
