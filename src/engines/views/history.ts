import type { SnapshotDigest } from '@/types/asup'
import type { Translate } from '@/types/deck'
import { dailyDigests, detailView, overlapping } from './helpers'
import type { Chart, Tone, ViewBuilder } from './types'

const TOP = 5
const LINE_TONES: Tone[] = ['accent', 'orange', 'primary', 'red', 'muted']

export interface HistoryEvent {
  date: string
  kind: 'versionChange' | 'reboot'
  from: string
  to: string
}

/** Events observed between consecutive digests only; a missing uptime on either side is no event. */
export function historyEvents(digests: SnapshotDigest[]): HistoryEvent[] {
  const sorted = [...digests].sort((a, b) => a.epoch - b.epoch)
  return sorted.flatMap((d, i): HistoryEvent[] => {
    const p = sorted[i - 1]
    if (!p) return []
    const ev: HistoryEvent[] = []
    if (p.version && d.version && p.version !== d.version)
      ev.push({ date: d.date, kind: 'versionChange', from: p.version, to: d.version })
    if (p.uptimeDays !== undefined && d.uptimeDays !== undefined && d.uptimeDays < p.uptimeDays)
      ev.push({
        date: d.date,
        kind: 'reboot',
        from: String(p.uptimeDays),
        to: String(d.uptimeDays),
      })
    return ev
  })
}

type Series = Map<string, number>

/** path -> date -> value, from the daily digests; an absent reading stays absent. */
function readings(
  days: SnapshotDigest[],
  pick: (m: SnapshotDigest['mtrees'][number]) => number | undefined,
) {
  const out = new Map<string, Series>()
  for (const d of days)
    for (const m of d.mtrees) {
      const v = pick(m)
      if (v !== undefined) out.set(m.path, (out.get(m.path) ?? new Map()).set(d.date, v))
    }
  return out
}

const delta = (s: Series) => {
  const v = [...s.values()]
  return (v.at(-1) ?? 0) - (v[0] ?? 0)
}

/** Line over the dates every kept series has (see overlapping): no value is invented, a narrower window is noted. */
function plot(
  t: Translate,
  what: string,
  drawn: [string, Series][],
  convert: (v: number) => number,
  axis: string,
): { chart?: Chart; notes: string[] } {
  const { kept, dates, dropped } = overlapping(drawn)
  const union = new Set(kept.flatMap(([, s]) => [...s.keys()]))
  if (kept.length === 0) return { notes: [t('capacity.history.noCommon', { what })] }
  return {
    chart: {
      kind: 'line',
      categories: dates,
      axis,
      series: kept.map(([name, s], j) => ({
        name,
        tone: LINE_TONES[j] ?? 'muted',
        values: dates.map((d) => convert(s.get(d) as number)),
      })),
    },
    notes: [
      ...(dropped ? [t('capacity.history.dropped', { count: dropped })] : []),
      ...(dates.length < union.size
        ? [t('capacity.history.narrow', { what, plotted: dates.length, total: union.size })]
        : []),
    ],
  }
}

export const historyView: ViewBuilder = (sys, { t, fmt }, i) => {
  const v = detailView(sys, i, 'history', undefined, t('capacity.history.title'))
  const days = dailyDigests(sys.history.digests)
  const events = historyEvents(sys.history.digests)
  const charts: Chart[] = []
  const notes: string[] = []
  const text: string[] = []
  if (sys.history.digests.length < 2) text.push(t('capacity.history.timelineNone'))
  else if (events.length === 0)
    text.push(t('capacity.history.timelineQuiet', { n: sys.history.digests.length }))
  if (days.length < 2) {
    text.push(t('capacity.history.trendsNone'))
  } else {
    // A day without an alerts section is unknown and left out, never drawn as 0.
    const alerts: Series = new Map(
      days.flatMap((d) => (d.alertCount === undefined ? [] : [[d.date, d.alertCount] as const])),
    )
    const label = t('capacity.history.alerts')
    const p = alerts.size
      ? plot(t, label, [[label, alerts]], (n) => n, label)
      : { notes: [t('capacity.history.alertsNone')], chart: undefined }
    if (p.chart) charts.push(p.chart)
    notes.push(...p.notes)
  }
  const tables = []
  if (events.length) {
    tables.push({
      headers: ['date', 'event', 'detail'].map((k) => t(`capacity.history.col.${k}`)),
      rows: events.map((e) => [
        e.date,
        t(`capacity.history.event.${e.kind}`),
        e.kind === 'versionChange'
          ? `${e.from} → ${e.to}`
          : t('capacity.history.uptimeChange', { from: e.from, to: e.to }),
      ]),
      sheet: 'System history',
    })
  }
  if (days.length >= 2) {
    // Ranked by growth over the readings the MTree has; fewer than two readings has no delta.
    const sizes = [...readings(days, (m) => m.sizeGiB)].filter(([, s]) => s.size > 1)
    const growers = sizes
      .map((e) => ({ e, d: delta(e[1]) }))
      .filter((x) => x.d > 0)
      .sort((a, b) => b.d - a.d)
      .slice(0, TOP)
    const unit = fmt.unit.big
    const what = t('capacity.history.growers', { unit })
    if (growers.length === 0) notes.push(t('capacity.history.growersNone'))
    else {
      const p = plot(
        t,
        what,
        growers.map((x) => x.e),
        fmt.big,
        unit,
      )
      if (p.chart) charts.push(p.chart)
      notes.push(...p.notes)
      tables.push({
        title: what,
        headers: ['mtree', 'first', 'last', 'delta', 'readings'].map((k) =>
          t(`capacity.history.col.${k}`),
        ),
        rows: growers.map(({ e: [path, s], d }) => [
          path,
          fmt.gib([...s.values()][0]),
          fmt.gib([...s.values()].at(-1)),
          fmt.gib(d),
          String(s.size),
        ]),
      })
    }
    const drift = [...readings(days, (m) => m.factor7d)]
      .filter(([, s]) => s.size > 1)
      .map((e) => ({ e, d: Math.abs(delta(e[1])) }))
      .sort((a, b) => b.d - a.d)
      .slice(0, TOP)
    const driftWhat = t('capacity.history.drift')
    if (drift.length === 0) notes.push(t('capacity.history.driftNone'))
    else {
      const p = plot(
        t,
        driftWhat,
        drift.map((x) => x.e),
        (n) => n,
        driftWhat,
      )
      if (p.chart) charts.push(p.chart)
      notes.push(...p.notes)
    }
  }
  return { ...v, charts, tables, text, notes }
}
