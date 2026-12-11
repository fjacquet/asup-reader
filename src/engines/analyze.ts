import type { SystemHistory } from '@/types/asup'
import type { SystemAnalysis } from '@/types/facts'
import { buildCapacitySeries, compressionTrend, projectCapacity } from './analytics/capacity'
import { extractFacts } from './facts'
import { evaluateFindings } from './findings/evaluate'

const day = (epoch: number) => new Date(epoch * 1000).toISOString().slice(0, 10)

export function analyzeSystem(history: SystemHistory, now: Date): SystemAnalysis {
  const facts = extractFacts(history.latest)
  const perSnap = history.snapshots.map((s) => ({
    date: day(s.identity.generatedEpoch),
    facts: extractFacts(s),
  }))
  const capacitySeries = buildCapacitySeries(
    perSnap.map(({ date, facts: f }) => ({
      weekly: f.consumptionWeekly,
      daily: f.consumptionDaily,
      usage: f.capacity ? { date, availGiB: f.capacity.availGiB } : undefined,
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
