import type { AsupSnapshot } from '@/types/asup'
import type { Cleaning, FileAge, MemorySummary, NetworkTopology } from '@/types/facts'
import { findSubsection, num } from './lookup'

const rows = (lines: string[]): string[][] =>
  lines.filter((l) => l.trim() !== '' && !/^[-\s]+$/.test(l)).map((l) => l.trim().split(/\s{2,}/))

/** Undefined when none of the three network subsections exists; a missing one yields []. */
export function extractNetworkTopology(snap: AsupSnapshot): NetworkTopology | undefined {
  const agg = findSubsection(snap, 'Net Aggregate Show')
  const fo = findSubsection(snap, 'Net Failover Show')
  const lldp = findSubsection(snap, 'LLDP Information')
  if (!agg && !fo && !lldp) return undefined
  const members = (s: string | undefined) =>
    (s ?? '')
      .split(/[,\s]+/)
      .map((x) => x.trim())
      .filter(Boolean)
  return {
    aggregates: rows(agg?.lines ?? [])
      .filter((c) => c.length >= 4 && c[0] !== 'Ifname')
      .map((c) => ({ name: c[0] ?? '', members: members(c[3]), mode: c[2] })),
    // shortcut: non-empty failover layout is unverified (only "No interfaces in failover mode." seen); name + last column
    failovers: rows(fo?.lines ?? [])
      .filter((c) => c.length >= 2 && c[0] !== 'Ifname')
      .map((c) => ({ name: c[0] ?? '', members: members(c[c.length - 1]) })),
    neighbors: rows(lldp?.lines ?? [])
      .filter((c) => c.length === 3 && c[0] !== 'Local port')
      .map((c) => ({ port: c[0] ?? '', sysName: c[1], remotePort: c[2] })),
  }
}

export function extractFileAge(snap: AsupSnapshot): FileAge | undefined {
  const sub = findSubsection(snap, 'File Distribution')
  if (!sub) return undefined
  const totalFiles = num(/^\s*([\d,]+) files in/m.exec(sub.lines.join('\n'))?.[1])
  const buckets: FileAge['buckets'] = []
  for (const l of sub.lines) {
    const m =
      /^(.+?)\s{2,}([\d,]+)\s+[\d.]+\s+[\d.]+\s+([\d,]+(?:\.\d+)?)\s+[\d.]+\s+[\d.]+\s*$/.exec(
        l.trim(),
      )
    const files = num(m?.[2])
    const spaceGiB = num(m?.[3])
    if (m?.[1] && files !== undefined && spaceGiB !== undefined)
      buckets.push({ age: m[1], files, spaceGiB })
  }
  if (totalFiles === undefined && buckets.length === 0) return undefined
  return { totalFiles, buckets }
}

export function extractCleaning(snap: AsupSnapshot): Cleaning | undefined {
  const text = (findSubsection(snap, 'Filesystem Cleaning Configuration')?.lines ?? []).join('\n')
  const sched = /scheduled to run "(\w+)" at "(\d\d)(\d\d)"/.exec(text)
  const throttlePct = num(/(\d+) Percent Throttle/.exec(text)?.[1])
  const schedule = sched ? `${sched[1]} ${sched[2]}:${sched[3]}` : undefined
  if (schedule === undefined && throttlePct === undefined) return undefined
  return { schedule, throttlePct }
}

export function extractMemory(snap: AsupSnapshot): MemorySummary | undefined {
  const text = (findSubsection(snap, 'System Memory Summary')?.lines ?? []).join('\n')
  const totalMiB = num(/Total memory:\s+([\d,]+) MiB/.exec(text)?.[1])
  const availableMiB = num(/Available memory:\s+([\d,]+) MiB/.exec(text)?.[1])
  if (totalMiB === undefined && availableMiB === undefined) return undefined
  return { totalMiB, availableMiB }
}
