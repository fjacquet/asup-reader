import { singleSwitch } from '@engines/findings/evaluate'
import { THRESHOLDS } from '@engines/findings/rules'
import type { Enclosure } from '@/types/facts'
import { detailView, na } from './helpers'
import type { Chart, Tile, Tone, ViewBuilder } from './types'

const WORST_DISKS = 5
const FAILURES_SHOWN = 10
const LINE_TONES: Tone[] = ['red', 'orange', 'accent', 'primary', 'muted']

/** Worst 5 disks by latest reallocated sectors; a disk with one measurement has no trend. */
export const storageTrendView: ViewBuilder = (sys, { t }, i) => {
  const v = detailView(sys, i, 'storageTrend', undefined, t('storage.trend.title'))
  const digests = [...sys.history.digests].sort((a, b) => a.epoch - b.epoch)
  const points = new Map<string, { date: string; sectors: number }[]>()
  for (const d of digests)
    for (const r of d.reallocated)
      points.set(r.disk, [...(points.get(r.disk) ?? []), { date: d.date, sectors: r.sectors }])
  const last = (p: { sectors: number }[]) => p[p.length - 1]?.sectors ?? 0
  const worst = [...points].sort((a, b) => last(b[1]) - last(a[1])).slice(0, WORST_DISKS)
  const failures = [...(sys.analysis.facts.diskFailures ?? [])]
    .sort((a, b) => b.time.localeCompare(a.time))
    .slice(0, FAILURES_SHOWN)
  const failTable = failures.length
    ? [
        {
          title: t('storage.trend.failures'),
          headers: ['time', 'disk', 'enclosure', 'serial'].map((k) =>
            t(`storage.trend.failCol.${k}`),
          ),
          rows: failures.map((f) => [f.time, f.disk, f.encSerial, f.diskSerial]),
        },
      ]
    : []
  if (worst.length === 0) return { ...v, text: [t('storage.trend.none')], tables: failTable }
  const drawn = worst.filter(([, p]) => p.length > 1)
  const dates = [...new Set(drawn.flatMap(([, p]) => p.map((x) => x.date)))].sort()
  const charts: Chart[] = drawn.length
    ? [
        {
          kind: 'line',
          categories: dates,
          axis: t('storage.trend.unit'),
          series: drawn.map(([disk, p], j) => {
            let prev = p[0]?.sectors ?? 0 // shortcut: a missing date repeats the previous reading
            return {
              name: disk,
              tone: LINE_TONES[j] ?? 'muted',
              values: dates.map((d) => (prev = p.find((x) => x.date === d)?.sectors ?? prev)),
            }
          }),
        },
      ]
    : []
  return {
    ...v,
    charts,
    tables: [
      {
        headers: ['disk', 'latest', 'points'].map((k) => t(`storage.trend.col.${k}`)),
        rows: worst.map(([disk, p]) => [disk, String(last(p)), String(p.length)]),
        sheet: 'Storage trend',
      },
      ...failTable,
    ],
    notes: worst
      .filter(([, p]) => p.length === 1)
      .map(([disk, p]) => t('storage.trend.single', { disk, sectors: last(p) })),
  }
}

type Count = { ok: number; total: number } | undefined
const countTone = (c: Count): Tone =>
  c === undefined ? 'unknown' : c.ok >= c.total ? 'ok' : c.ok === 0 ? 'red' : 'orange'
const countText = (c: Count) => (c ? `${c.ok}/${c.total}` : '')
// Enclosure temperature reuses the disk thresholds: there is no separate enclosure limit.
const tempTone = (c: number | undefined): Tone =>
  c === undefined
    ? 'unknown'
    : c >= THRESHOLDS.tempRedC
      ? 'red'
      : c >= THRESHOLDS.tempOrangeC
        ? 'orange'
        : 'ok'
const ctrlTone = (c: Enclosure['controllers']): Tone =>
  !c?.length ? 'unknown' : c.every((x) => /^ok$/i.test(x.status)) ? 'ok' : 'orange'
const sasTone = (n: number | undefined): Tone =>
  n === undefined ? 'unknown' : n > 0 ? 'orange' : 'ok'

export const enclosureView: ViewBuilder = (sys, { t }, i) => {
  const { enclosures } = sys.analysis.facts
  const v = detailView(sys, i, 'enclosure', undefined, t('storage.enclosure.title'))
  if (enclosures.length === 0) return { ...v, text: [t('storage.enclosure.none')] }
  const cols = ['fans', 'psu', 'temp', 'controller', 'sas'].map((k) =>
    t(`storage.enclosure.col.${k}`),
  )
  const cell = (j: number, value: string, tone: Tone): Tile => ({
    label: cols[j] ?? '',
    value,
    tone,
  })
  return {
    ...v,
    charts: [
      {
        kind: 'lights',
        sheet: 'Enclosures',
        cols,
        rows: enclosures.map((e) => ({
          label: e.id,
          cells: [
            cell(0, countText(e.fans), countTone(e.fans)),
            cell(1, countText(e.psus), countTone(e.psus)),
            cell(2, e.maxTempC === undefined ? '' : `${e.maxTempC}`, tempTone(e.maxTempC)),
            cell(3, e.controllers?.map((c) => c.status).join(' / ') ?? '', ctrlTone(e.controllers)),
            cell(4, e.sasErrors === undefined ? '' : String(e.sasErrors), sasTone(e.sasErrors)),
          ],
        })),
      },
    ],
  }
}

export const networkTopologyView: ViewBuilder = (sys, { t }, i) => {
  const { network: net, ports } = sys.analysis.facts
  const v = detailView(sys, i, 'networkTopology', undefined, t('storage.network.title'))
  if (!net) return { ...v, text: [t('storage.network.none')] }
  const lldp = net.neighbors.length > 0
  const groups = [
    ...net.aggregates.map((a) => ({ ...a, flagged: singleSwitch(net, a.members) !== undefined })),
    ...(net.failovers ?? []).map((f) => ({
      ...f,
      mode: t('storage.network.failover'),
      flagged: false,
    })),
  ]
  const members = groups.flatMap((g) => g.members.map((port) => ({ g, port })))
  const neighbor = (p: string) => net.neighbors.find((n) => n.port === p)
  const lldpNone = t('storage.network.lldpNone')
  const counters = [
    ['rxErrors', 'rxErrors'],
    ['txErrors', 'txErrors'],
    ['rxDropped', 'rxDropped'],
    ['txDropped', 'txDropped'],
  ] as const
  const defined = ports.some((p) => counters.some(([, k]) => p[k] !== undefined))
  const bad = ports.filter((p) => counters.some(([, k]) => (p[k] ?? 0) > 0))
  const noteCounters = !defined
    ? t('storage.network.countersNone')
    : bad.length === 0
      ? t('storage.network.countersClean')
      : undefined
  return {
    ...v,
    charts: bad.length
      ? [
          {
            kind: 'bar',
            horizontal: false,
            categories: bad.map((p) => p.name),
            axis: t('storage.network.unit'),
            series: counters.map(([name, k], j) => ({
              name: t(`storage.network.${name}`),
              values: bad.map((p) => p[k] ?? 0),
              tone: LINE_TONES[j] ?? 'muted',
            })),
          },
        ]
      : [],
    tables: [
      {
        headers: ['aggregate', 'mode', 'port', 'switch', 'remote'].map((k) =>
          t(`storage.network.col.${k}`),
        ),
        rows: members.map(({ g, port }) => [
          g.name,
          na(t, g.mode),
          port,
          lldp ? na(t, neighbor(port)?.sysName) : lldpNone,
          na(t, neighbor(port)?.remotePort),
        ]),
        tones: members.map(({ g }) => (g.flagged ? 'orange' : undefined)),
        sheet: 'Network topology',
      },
    ],
    notes: [...(lldp ? [] : [lldpNone]), ...(noteCounters ? [noteCounters] : [])],
  }
}
