import type { AsupSnapshot, SnapshotDigest } from '@/types/asup'
import { extractFacts } from './facts'
import { findSubsection } from './facts/lookup'
import { latestRow } from './facts/replication'
import { localDay } from './localDay'

// `up 151 days` -> 151; `up 12:03` (under a day) -> 0; anything else is unknown.
function uptimeDays(text: string | undefined): number | undefined {
  const d = text?.match(/\bup\s+(\d+)\s+days?\b/)
  if (d?.[1]) return Number(d[1])
  return text && /\bup\s+\d+:\d+/.test(text) ? 0 : undefined
}

// Small, JSON-friendly summary of one snapshot: lets the raw text be dropped.
export function digestSnapshot(snap: AsupSnapshot): SnapshotDigest {
  const f = extractFacts(snap)
  const rows = f.replicationDetail?.rows ?? []
  const latestByCtx = new Map<number, { lagHours?: number }>()
  for (const c of new Set(rows.map((r) => r.ctx)))
    latestByCtx.set(c, latestRow(rows.filter((r) => r.ctx === c)) ?? {})
  const slim = (pts: { date: string; availableGiB: number }[]) =>
    pts.map(({ date, availableGiB }) => ({ date, availableGiB }))
  return {
    date: localDay(snap.identity.generatedEpoch),
    epoch: snap.identity.generatedEpoch,
    version: snap.identity.ddosVersion,
    uptimeDays: uptimeDays(snap.identity.uptime),
    sizeGiB: f.capacity?.sizeGiB,
    usedGiB: f.capacity?.usedGiB,
    totalFactor: f.compression?.totalFactor,
    alertCount: findSubsection(snap, 'Current Alerts') ? f.alerts.length : undefined,
    mtrees: f.mtrees.map((m) => ({
      path: m.path,
      sizeGiB: m.preCompGiB,
      factor7d: m.comp7d?.totalFactor,
    })),
    replLag: [...latestByCtx].map(([ctx, r]) => ({ ctx, lagHours: r.lagHours })),
    reallocated: f.disks.flatMap((d) =>
      d.reallocatedSectors === undefined ? [] : [{ disk: d.id, sectors: d.reallocatedSectors }],
    ),
    consumption: { weekly: slim(f.consumptionWeekly), daily: slim(f.consumptionDaily) },
  }
}
