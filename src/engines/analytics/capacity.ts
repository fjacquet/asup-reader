import type { CapacityPoint, ConsumptionPoint, Projection } from '@/types/facts'

const DAY = 86_400_000
const toDay = (d: string) => Date.parse(`${d}T00:00:00Z`) / DAY
const toDate = (day: number) => new Date(day * DAY).toISOString().slice(0, 10)

export function buildCapacitySeries(
  inputs: {
    weekly: ConsumptionPoint[]
    daily: ConsumptionPoint[]
    usage?: { date: string; availGiB: number }
  }[],
): CapacityPoint[] {
  const byDate = new Map<string, number>()
  for (const i of inputs) {
    for (const p of [...i.weekly, ...i.daily]) byDate.set(p.date, p.availableGiB)
    if (i.usage) byDate.set(i.usage.date, i.usage.availGiB)
  }
  return [...byDate]
    .map(([date, availableGiB]) => ({ date, availableGiB }))
    .sort((a, b) => a.date.localeCompare(b.date))
}

export function projectCapacity(series: CapacityPoint[], sizeGiB: number): Projection | undefined {
  const first = series[0]
  const last = series.at(-1)
  if (!first || !last || series.length < 3) return undefined
  const x0 = toDay(first.date)
  const xs = series.map((p) => toDay(p.date) - x0)
  const ys = series.map((p) => sizeGiB - p.availableGiB)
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
