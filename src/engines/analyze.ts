import type { SystemHistory } from '@/types/asup'
import type { SystemAnalysis } from '@/types/facts'
import { buildCapacitySeries, compressionTrend, projectCapacity } from './analytics/capacity'
import { extractFacts } from './facts'
import { evaluateFindings } from './findings/evaluate'

// Local date, like the consumption tables and the rules' local-time clock.
export const localDay = (epoch: number) => {
  const d = new Date(epoch * 1000)
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function analyzeSystem(history: SystemHistory, now: Date): SystemAnalysis {
  const facts = extractFacts(history.latest)
  const perSnap = history.snapshots.map((s) => ({
    date: localDay(s.identity.generatedEpoch),
    facts: extractFacts(s),
  }))
  const capacitySeries = buildCapacitySeries(
    perSnap.map(({ date, facts: f }) => ({
      weekly: f.consumptionWeekly,
      daily: f.consumptionDaily,
      usage: f.capacity
        ? { date, usedGiB: f.capacity.usedGiB, sizeGiB: f.capacity.sizeGiB }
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
      perSnap.map(({ date, facts: f }) => ({ date, totalFactor: f.compression?.totalFactor })),
    ),
    findings: evaluateFindings(facts, projection, now),
  }
}
