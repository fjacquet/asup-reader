import { excelDate, fiferKv, fiferRows, num, tbToGiB } from '@engines/parser/fifer'
import type {
  Availability,
  CapacityNow,
  Compression,
  CompWindow,
  ConsumptionPoint,
  LicenseEntry,
  Licenses,
} from '@/types/facts'
import type { FiferExport } from '@/types/fifer'

const gib = (s: string | undefined): number | undefined => {
  const n = num(s)
  return n === undefined ? undefined : tbToGiB(n)
}
const pct = (s: string | undefined): number | undefined => {
  const n = num(s)
  return n === undefined ? undefined : n * 100
}

export function extractCapacity(e: FiferExport): CapacityNow | undefined {
  const kv = fiferKv(e, 'Active Tier Detail')
  const sizeGiB = gib(kv['Post-Comp Size (TB)'])
  const usedGiB = gib(kv['Post-Comp Used (TB)'])
  if (sizeGiB === undefined || usedGiB === undefined || sizeGiB === 0) return undefined
  return {
    sizeGiB,
    usedGiB,
    availGiB: sizeGiB - usedGiB,
    usedPct: Math.round((usedGiB / sizeGiB) * 1000) / 10,
    cleanableGiB: gib(kv['Cleanable (TB)']),
    preCompGiB: gib(kv['Pre-Comp Used (TB)']),
  }
}

const window = (kv: Record<string, string>, label: string): CompWindow => ({
  preCompGiB: gib(kv[`${label} Pre-Comp (TB)`]),
  postCompGiB: gib(kv[`${label} Post-Comp (TB)`]),
  globalFactor: num(kv[`${label} Global Comp`]),
  localFactor: num(kv[`${label} Local Comp`]),
  totalFactor: num(kv[`${label} Total Comp`]),
})

export function extractCompression(e: FiferExport): Compression | undefined {
  const kv = fiferKv(e, 'Active Tier Detail')
  const totalFactor = num(kv['Reduction Ratio'])
  if (totalFactor === undefined) return undefined
  return {
    preCompGiB: gib(kv['Pre-Comp Used (TB)']),
    postCompGiB: gib(kv['Post-Comp Used (TB)']),
    totalFactor,
    last24h: window(kv, 'Last 24 Hours'),
    last7d: window(kv, 'Last 7 Days'),
  }
}

export function extractAvailability(e: FiferExport): Availability | undefined {
  const kv = fiferKv(e, 'System Detail')
  const a: Availability = {
    systemPct: pct(kv['System Availability']),
    systemExclControlledPct: pct(kv['System Availability Exluding Controlled Downtime']),
    fsPct: pct(kv['Filesystem Availability']),
    fsExclControlledPct: pct(kv['Filesystem Availability Exluding Controlled Downtime']),
  }
  return Object.values(a).every((v) => v === undefined) ? undefined : a
}

export function extractConsumptionWeekly(e: FiferExport): ConsumptionPoint[] {
  const out: ConsumptionPoint[] = []
  for (const r of fiferRows(e, 'Active Tier Dashboard')) {
    const date = num(r.Date)
    const availableGiB = gib(r['Available Capacity (TB)'])
    const consumedGiB = gib(r['Post-Comp Used (TB)'])
    const dataGiB = gib(r['Data (TB)'])
    const replGiB = gib(r['Repl (TB)'])
    const ovhdGiB = gib(r['Ovhd (TB)'])
    const cleanedGiB = gib(r['Cleaned (TB)'])
    if (
      date === undefined ||
      availableGiB === undefined ||
      consumedGiB === undefined ||
      dataGiB === undefined ||
      replGiB === undefined ||
      ovhdGiB === undefined ||
      cleanedGiB === undefined
    )
      continue
    out.push({
      date: excelDate(date),
      availableGiB,
      consumedGiB,
      dataGiB,
      replGiB,
      ovhdGiB,
      cleanedGiB,
    })
  }
  return out
}

export function extractLicenses(e: FiferExport): Licenses | undefined {
  const caps = fiferRows(e, 'Capacity Licenses')
  const entries: LicenseEntry[] = [
    ...caps.map((r) => ({
      feature: r.Feature ?? '',
      capacity: r['Usable Capacity (TiB)'] ? `${r['Usable Capacity (TiB)']} TiB` : '',
      type: r['License Type'] ?? '',
      state: r['License State'] ?? '',
      expiration: r['Expiration Date'] ?? '',
    })),
    ...fiferRows(e, 'Feature Licenses').map((r) => ({
      feature: r.Feature ?? '',
      capacity: r.Count ?? '',
      type: r['License Type'] ?? '',
      state: r['License State'] ?? '',
      expiration: r['Expiration Date'] ?? '',
    })),
  ]
  if (entries.length === 0) return undefined
  const active = caps.find((r) => r.Feature === 'CAPACITY-ACTIVE')
  return { activeTierTiB: num(active?.['Usable Capacity (TiB)']), entries }
}
