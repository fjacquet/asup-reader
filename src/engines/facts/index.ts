import type { AsupSnapshot } from '@/types/asup'
import type { Facts } from '@/types/facts'
import {
  extractAvailability,
  extractCapacity,
  extractCompression,
  extractConsumption,
  extractLicenses,
} from './capacity'
import { extractDisks, extractEnclosures, extractPorts, extractRoutes } from './hardware'
import { extractAlerts, extractDiskStates, extractNvram, extractStability } from './health'
import { extractMtrees } from './mtrees'
import { extractPerf } from './perf'
import { extractCertificates, extractNtp, extractReplication, extractSecurity } from './security'

export function extractFacts(snap: AsupSnapshot): Facts {
  return {
    capacity: extractCapacity(snap),
    compression: extractCompression(snap),
    availability: extractAvailability(snap),
    consumptionDaily: extractConsumption(snap, 'daily'),
    consumptionWeekly: extractConsumption(snap, 'weekly'),
    licenses: extractLicenses(snap),
    mtrees: extractMtrees(snap),
    alerts: extractAlerts(snap, 'current'),
    alertsHistory: extractAlerts(snap, 'history'),
    diskStates: extractDiskStates(snap),
    disks: extractDisks(snap),
    enclosures: extractEnclosures(snap),
    nvram: extractNvram(snap),
    ports: extractPorts(snap),
    routes: extractRoutes(snap),
    replication: extractReplication(snap),
    perf: extractPerf(snap),
    certificates: extractCertificates(snap),
    security: extractSecurity(snap),
    ntp: extractNtp(snap),
    stability: extractStability(snap),
  }
}
