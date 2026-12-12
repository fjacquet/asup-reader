import { excelDate, fiferKv, fiferRows, num } from '@engines/parser/fifer'
import type { FiferExport, FiferExtras } from '@/types/fifer'

const date = (s: string | undefined): string | undefined => {
  const v = s?.trim()
  return v && v.toUpperCase() !== 'N/A' ? v : undefined
}

export function extractExtras(e: FiferExport): FiferExtras {
  const kv = fiferKv(e, 'System Detail')
  return {
    customer: date(kv['Customer Name']),
    scores: {
      security: num(kv['Security Score']),
      operations: num(kv['Operations Score']),
      configuration: num(kv['Configuration Score']),
      risk: num(kv['Risk Factor']),
    },
    concerns: fiferRows(e, 'Concerns').map((r) => ({
      category: r.Category ?? '',
      focus: r['Focus Area'] ?? '',
      severity: r.Severity ?? '',
      deduction: num(r.Deduction),
      concern: r.Concern ?? '',
      details: r.Details ?? '',
    })),
    cves: fiferRows(e, 'PPDD CVEs').map((r) => {
      const cvss = num(r.CVSS)
      return {
        id: r.CVE ?? '',
        cvss: cvss === undefined ? undefined : Math.round(cvss * 10) / 10,
        severity: r.Severity ?? '',
        published: r.Published ?? '',
        summary: r.Summary ?? '',
        url: r.URL ?? '',
      }
    }),
    lifecycle: {
      modelEndOfSupport: date(kv['Model End of Support Date']),
      ddosEndOfSupport: date(kv['DDOS End of Support Date']),
      contractStart: date(kv['Contract Start']),
      contractEnd: date(kv['Contract End']),
    },
    trend: fiferRows(e, 'Active Tier Dashboard Data 1').flatMap((r) => {
      const d = num(r.Date)
      const usedTB = num(r['Post-Comp Used (TB)'])
      const sizeTB = num(r['Post-Comp Size (TB)'])
      if (d === undefined || usedTB === undefined || sizeTB === undefined) return []
      return [
        { date: excelDate(d), usedTB, sizeTB, projectedTB: num(r['Projected Post-Comp Used']) },
      ]
    }),
    notProvided: ['disks', 'enclosures', 'perf', 'alerts', 'stability', 'nvram'],
  }
}
