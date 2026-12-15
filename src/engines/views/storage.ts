import { singleSwitch } from '@engines/findings/evaluate'
import { THRESHOLDS } from '@engines/findings/rules'
import type { Enclosure } from '@/types/facts'
import { detailView, na, overlapping } from './helpers'
import type { Chart, Tile, Tone, ViewBuilder } from './types'

const WORST_DISKS = 5
const FAILURES_SHOWN = 10
const LINE_TONES: Tone[] = ['red', 'orange', 'accent', 'primary', 'muted']

/** Worst 5 disks by latest reallocated sectors; a disk with one measurement has no trend. */
export const storageTrendView: ViewBuilder = (sys, { t }, i) => {
  const v = detailView(sys, i, 'storageTrend', undefined, t('storage.trend.title'))
  const digests = [...sys.history.digests].sort((a, b) => a.epoch - b.epoch)
  // disk -> date -> sectors; digests are in epoch order, so the latest of a day wins.
  const points = new Map<string, Map<string, number>>()
  for (const d of digests)
    for (const r of d.reallocated)
      points.set(r.disk, (points.get(r.disk) ?? new Map<string, number>()).set(d.date, r.sectors))
  const last = (p: Map<string, number>) => [...p.values()].pop() ?? 0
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
  const { kept: drawn, dates, dropped } = overlapping(worst.filter(([, p]) => p.size > 1))
  const charts: Chart[] =
    dates.length > 1
      ? [
          {
            kind: 'line',
            categories: dates,
            axis: t('storage.trend.unit'),
            series: drawn.map(([disk, p], j) => ({
              name: disk,
              tone: LINE_TONES[j] ?? 'muted',
              values: dates.map((d) => p.get(d) ?? 0),
            })),
          },
        ]
      : []
  return {
    ...v,
    charts,
    tables: [
      {
        headers: ['disk', 'latest', 'points'].map((k) => t(`storage.trend.col.${k}`)),
        rows: worst.map(([disk, p]) => [disk, String(last(p)), String(p.size)]),
        sheet: 'Storage trend',
      },
      ...failTable,
    ],
    notes: [
      ...worst
        .filter(([, p]) => p.size === 1)
        .map(([disk, p]) => t('storage.trend.single', { disk, sectors: last(p) })),
      ...(dropped && charts.length ? [t('capacity.history.dropped', { count: dropped })] : []),
      ...(worst.some(([, p]) => p.size > 1) && !charts.length ? [t('storage.trend.noCommon')] : []),
    ],
  }
}

type Count = { ok: number; total: number } | undefined
const countTone = (c: Count): Tone =>
  c === undefined || c.total === 0
    ? 'unknown'
    : c.ok >= c.total
      ? 'ok'
      : c.ok === 0
        ? 'red'
        : 'orange'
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
// Status is free text: only a clear fault is orange, an unrecognised word stays unknown.
const FAULT = /degrad|fail|fault|error|offline|critical|down/i
const ctrlTone = (c: Enclosure['controllers']): Tone =>
  !c?.length
    ? 'unknown'
    : c.some((x) => FAULT.test(x.status))
      ? 'orange'
      : c.every((x) => /^ok$/i.test(x.status))
        ? 'ok'
        : 'unknown'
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
  // One bar per defined, non-zero counter: an undefined counter is never drawn as 0.
  const bars = ports.flatMap((p) =>
    counters.flatMap(([name, k]) => {
      const n = p[k]
      return n !== undefined && n > 0 ? [{ port: p.name, name, n }] : []
    }),
  )
  const noteCounters = !defined
    ? t('storage.network.countersNone')
    : bars.length === 0
      ? t('storage.network.countersClean')
      : undefined
  return {
    ...v,
    charts: bars.length
      ? [
          {
            kind: 'bar',
            horizontal: false,
            categories: bars.map((b) => `${b.port} ${t(`storage.network.${b.name}`)}`),
            axis: t('storage.network.unit'),
            series: [
              { name: t('storage.network.unit'), values: bars.map((b) => b.n), tone: 'orange' },
            ],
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
      ...(sys.analysis.facts.routes.length > 0
        ? [
            {
              headers: ['gateway', 'source', 'interface'].map((k) =>
                t(`storage.network.route.${k}`),
              ),
              rows: sys.analysis.facts.routes.map((r) => [r.gateway, r.source, r.interfaceAddress]),
            },
          ]
        : []),
    ],
    notes: [...(lldp ? [] : [lldpNone]), ...(noteCounters ? [noteCounters] : [])],
  }
}
