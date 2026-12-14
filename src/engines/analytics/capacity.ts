import { THRESHOLDS } from '@engines/findings/rules'
import type { CapacityPoint, ConsumptionPoint, Projection } from '@/types/facts'

const DAY = 86_400_000
const toDay = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY
const toDate = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

export function buildCapacitySeries(
  inputs: {
    weekly: Pick<ConsumptionPoint, 'date' | 'availableGiB'>[]
    daily: Pick<ConsumptionPoint, 'date' | 'availableGiB'>[]
    usage?: { date: string; usedGiB: number; sizeGiB: number }
  }[],
): CapacityPoint[] {
  // Backfill rows only expose available GiB: derive used from the first snapshot's size.
  const backfillSize = inputs.find((i) => i.usage)?.usage?.sizeGiB
  const byDate = new Map<string, CapacityPoint>()
  for (const i of inputs) {
    // Each snapshot's own size, so a gap day never falls back to the pre-expansion size.
    const size = i.usage?.sizeGiB ?? backfillSize
    if (size !== undefined)
      for (const p of [...i.weekly, ...i.daily]) {
        if (byDate.get(p.date)?.exact) continue
        byDate.set(p.date, {
          date: p.date,
          usedGiB: size - p.availableGiB,
          sizeGiB: size,
          exact: false,
        })
      }
    if (i.usage) byDate.set(i.usage.date, { ...i.usage, exact: true })
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export function projectCapacity(series: CapacityPoint[], sizeGiB: number): Projection | undefined {
  const exact = series.filter((p) => p.exact)
  const expansions: Projection['expansions'] = []
  let cut = ''
  for (let i = 1; i < exact.length; i++) {
    const a = exact[i - 1]
    const b = exact[i]
    if (!a || !b) continue
    if ((Math.abs(b.sizeGiB - a.sizeGiB) / a.sizeGiB) * 100 >= THRESHOLDS.expansionMinPct) {
      expansions.push({ date: b.date, fromGiB: a.sizeGiB, toGiB: b.sizeGiB })
      cut = b.date
    }
  }
  const inWindow = (pts: CapacityPoint[], from: string) => {
    const end = pts.at(-1)
    if (!end) return []
    const start = toDate(toDay(end.date) - THRESHOLDS.projectionWindowDays)
    return pts.filter((p) => p.date >= start && p.date >= from)
  }
  const exactPts = inWindow(exact, cut)
  // Fallback for a single file: regress in-file backfill too, assuming the size never changed.
  const pts = exactPts.length >= 3 ? exactPts : inWindow(series, '')
  const first = pts[0]
  const last = pts.at(-1)
  if (!first || !last || pts.length < 3) return undefined
  const x0 = toDay(first.date)
  const xs = pts.map((p) => toDay(p.date) - x0)
  const ys = pts.map((p) => p.usedGiB)
  const n = xs.length
  const mx = xs.reduce((a, b) => a + b, 0) / n
  const my = ys.reduce((a, b) => a + b, 0) / n
  let sxy = 0
  let sxx = 0
  for (let i = 0; i < n; i++) {
    sxy += ((xs[i] ?? 0) - mx) * ((ys[i] ?? 0) - my)
    sxx += ((xs[i] ?? 0) - mx) ** 2
  }
  const slope = sxx === 0 ? 0 : sxy / sxx
  const lastX = xs[n - 1] ?? 0
  const when = (frac: number) => {
    if (slope <= 0) return undefined
    const x = Math.ceil((sizeGiB * frac - (my - slope * mx)) / slope - 1e-9)
    return toDate(x0 + Math.max(x, lastX))
  }
  return {
    sizeGiB,
    points: n,
    fromDate: first.date,
    toDate: last.date,
    slopeGiBPerDay: Math.round(slope * 10) / 10,
    date80: when(0.8),
    date90: when(0.9),
    dateFull: when(1),
    expansions,
    windowDays: THRESHOLDS.projectionWindowDays,
  }
}

export function compressionTrend(
  inputs: { date: string; totalFactor?: number }[],
): { date: string; totalFactor: number }[] {
  const byDate = new Map<string, number>()
  for (const i of inputs) if (i.totalFactor !== undefined) byDate.set(i.date, i.totalFactor)
  return [...byDate]
    .map(([date, totalFactor]) => ({ date, totalFactor }))
    .sort((a, b) => a.date.localeCompare(b.date))
}
