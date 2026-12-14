import type { SystemHistory } from '@/types/asup'
import type { SystemAnalysis } from '@/types/facts'
import { buildCapacitySeries, compressionTrend, projectCapacity } from './analytics/capacity'
import { extractFacts } from './facts'
import { evaluateFindings } from './findings/evaluate'

export { localDay } from './localDay'

export function analyzeSystem(history: SystemHistory, now: Date): SystemAnalysis {
  const facts = extractFacts(history.latest)
  const capacitySeries = buildCapacitySeries(
    history.digests.map((d) => ({
      ...d.consumption,
      usage:
        d.usedGiB !== undefined && d.sizeGiB !== undefined
          ? { date: d.date, usedGiB: d.usedGiB, sizeGiB: d.sizeGiB }
          : undefined,
    })),
  )
  const projection = facts.capacity
    ? projectCapacity(capacitySeries, facts.capacity.sizeGiB)
    : undefined
  return {
    facts,
    capacitySeries,
    projection,
    compressionTrend: compressionTrend(
      history.digests.map(({ date, totalFactor }) => ({ date, totalFactor })),
    ),
    findings: evaluateFindings(facts, projection, now, history),
  }
}
