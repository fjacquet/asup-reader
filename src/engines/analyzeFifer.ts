import type { AsupSnapshot } from '@/types/asup'
import type { SystemDeckData } from '@/types/deck'
import type { FiferExport } from '@/types/fifer'
import { buildCapacitySeries, compressionTrend, projectCapacity } from './analytics/capacity'
import { extractFiferFacts } from './facts/fifer'
import { extractExtras } from './facts/fifer/extras'
import { evaluateFindings } from './findings/evaluate'
import { localDay } from './localDay'

export function analyzeFifer(e: FiferExport, now: Date): SystemDeckData {
  const snap: AsupSnapshot = {
    fileName: e.fileName,
    preamble: {},
    identity: e.identity,
    sections: [],
    warnings: [],
  }
  const facts = extractFiferFacts(e)
  const date = localDay(e.identity.generatedEpoch)
  const capacitySeries = buildCapacitySeries([
    {
      weekly: facts.consumptionWeekly,
      daily: facts.consumptionDaily,
      usage: facts.capacity
        ? { date, usedGiB: facts.capacity.usedGiB, sizeGiB: facts.capacity.sizeGiB }
        : undefined,
    },
  ])
  const projection = facts.capacity
    ? projectCapacity(capacitySeries, facts.capacity.sizeGiB)
    : undefined
  return {
    history: {
      serial: e.identity.serial,
      digests: [
        {
          date,
          epoch: e.identity.generatedEpoch,
          version: e.identity.ddosVersion,
          alertCount: facts.alerts.length,
          mtrees: [],
          replLag: [],
          reallocated: [],
          consumption: { weekly: [], daily: [] },
        },
      ],
      latest: snap,
    },
    analysis: {
      facts,
      capacitySeries,
      projection,
      compressionTrend: compressionTrend([{ date, totalFactor: facts.compression?.totalFactor }]),
      findings: evaluateFindings(facts, projection, now),
    },
    fifer: extractExtras(e),
  }
}
