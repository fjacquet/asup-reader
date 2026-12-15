import type { AsupSnapshot } from '@/types/asup'
import type { Facts } from '@/types/facts'
import {
  extractAvailability,
  extractCapacity,
  extractCompression,
  extractConsumption,
  extractLicenses,
} from './capacity'
import { extractDdBoost } from './ddboost'
import {
  extractDiskFailures,
  extractDisks,
  extractEnclosures,
  extractPorts,
  extractRoutes,
} from './hardware'
import { extractAlerts, extractDiskStates, extractNvram, extractStability } from './health'
import { extractCleaning, extractFileAge, extractMemory, extractNetworkTopology } from './network'
import { extractPerf } from './perf'
import { extractImmutability, extractProtection } from './protection'
import { extractReplicationDetail } from './replication'
import { extractCertificates, extractNtp, extractReplication, extractSecurity } from './security'

export function extractFacts(snap: AsupSnapshot): Facts {
  const replication = extractReplication(snap)
  return {
    capacity: extractCapacity(snap),
    compression: extractCompression(snap),
    availability: extractAvailability(snap),
    consumptionDaily: extractConsumption(snap, 'daily'),
    consumptionWeekly: extractConsumption(snap, 'weekly'),
    licenses: extractLicenses(snap),
    mtrees: extractProtection(snap, replication),
    alerts: extractAlerts(snap, 'current'),
    alertsHistory: extractAlerts(snap, 'history'),
    diskStates: extractDiskStates(snap),
    disks: extractDisks(snap),
    enclosures: extractEnclosures(snap),
    diskFailures: extractDiskFailures(snap),
    network: extractNetworkTopology(snap),
    fileAge: extractFileAge(snap),
    cleaning: extractCleaning(snap),
    memory: extractMemory(snap),
    nvram: extractNvram(snap),
    ports: extractPorts(snap),
    routes: extractRoutes(snap),
    replication,
    replicationDetail: extractReplicationDetail(snap),
    immutability: extractImmutability(snap),
    perf: extractPerf(snap),
    certificates: extractCertificates(snap),
    security: extractSecurity(snap),
    ntp: extractNtp(snap),
    stability: extractStability(snap),
    ...opt(extractDdBoost(snap)),
  }
}

const opt = (ddboost: Facts['ddboost']) => (ddboost ? { ddboost } : {})
