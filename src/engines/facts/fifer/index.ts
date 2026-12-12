import type { Facts } from '@/types/facts'
import type { FiferExport } from '@/types/fifer'
import {
  extractAvailability,
  extractCapacity,
  extractCompression,
  extractConsumptionWeekly,
  extractLicenses,
} from './capacity'
import { extractMtrees, extractReplication } from './mtrees'
import { extractCertificates, extractNtp, extractPorts, extractSecurity } from './system'

/** Topics the export does not carry stay empty/undefined (see extras.notProvided). */
export function extractFiferFacts(e: FiferExport): Facts {
  return {
    capacity: extractCapacity(e),
    compression: extractCompression(e),
    availability: extractAvailability(e),
    consumptionDaily: [],
    consumptionWeekly: extractConsumptionWeekly(e),
    licenses: extractLicenses(e),
    mtrees: extractMtrees(e),
    alerts: [],
    alertsHistory: [],
    diskStates: undefined,
    disks: [],
    enclosures: [],
    nvram: undefined,
    ports: extractPorts(e),
    routes: [],
    replication: extractReplication(e),
    perf: [],
    certificates: extractCertificates(e),
    security: extractSecurity(e),
    ntp: extractNtp(e),
    stability: { kernelErrorLines: [], pciErrorLines: [], recoveredReadErrors: [] },
  }
}
