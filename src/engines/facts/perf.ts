import type { AsupSnapshot } from '@/types/asup'
import type { PerfSample } from '@/types/facts'
import { findSection } from './lookup'

const ROW =
  /^(\d{4})\/(\d\d)\/(\d\d) (\d\d:\d\d:\d\d)\s+([\d.]+)\s+([\d.]+)\s+([\d.]+)\/\s*([\d.]+)\s+([\d.]+)\/\s*([\d.]+)\s+(\d+)/

export function extractPerf(snap: AsupSnapshot): PerfSample[] {
  const out: PerfSample[] = []
  for (const line of findSection(snap, 'SYSTEM SHOW PERFORMANCE LEGACY VIEW')?.lines ?? []) {
    const m = ROW.exec(line)
    if (!m) continue
    out.push({
      time: `${m[1]}-${m[2]}-${m[3]}T${m[4]}`,
      readMBs: Number(m[5]),
      writeMBs: Number(m[6]),
      replNetInMBs: Number(m[7]),
      replNetOutMBs: Number(m[8]),
      replPreInMBs: Number(m[9]),
      replPreOutMBs: Number(m[10]),
      opsPerSec: Number(m[11]),
    })
  }
  return out
}
