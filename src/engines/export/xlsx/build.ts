import { makeFmt } from '@engines/export/format'
import { findingValue, statusWord, systemLevel } from '@engines/views/helpers'
import { historyEvents } from '@engines/views/history'
import * as XLSX from 'xlsx'
import type { DeckInput, Translate } from '@/types/deck'
import { type AnnexEntry, freeLines, planAnnex } from '../annex'

type Cell = string | number | boolean | undefined
type Rows = Cell[][]
type Facts = DeckInput['systems'][number]['analysis']['facts']

/** Tab name (not translated, the deck cites it) -> header keys (`xlsx.<key>`). */
const COLUMNS: Record<string, string[]> = {
  Systems: [
    'system',
    'serial',
    'model',
    'ddos',
    'generated',
    'sizeGiB',
    'usedGiB',
    'usedPct',
    'findings',
    'uptime',
    'totalFactor',
    'status',
  ],
  Alerts: ['system', 'scope', 'id', 'postTime', 'severity', 'class', 'object', 'message', 'code'],
  Disks: [
    'system',
    'id',
    'slot',
    'model',
    'firmware',
    'serial',
    'capacity',
    'type',
    'reallocated',
    'tempC',
    'latencyMs',
    'busyPct',
  ],
  Enclosures: [
    'system',
    'id',
    'model',
    'serial',
    'state',
    'capacity',
    'fans',
    'psus',
    'maxTempC',
    'controllers',
    'sasErrors',
  ],
  Ports: [
    'system',
    'name',
    'speed',
    'supportedSpeeds',
    'linkUp',
    'adminUp',
    'state',
    'mtu',
    'rxPackets',
    'txPackets',
    'rxErrors',
    'rxDropped',
    'txErrors',
    'txDropped',
  ],
  Licenses: ['system', 'feature', 'capacity', 'type', 'state', 'expiration'],
  MTrees: [
    'system',
    'path',
    'preCompGiB',
    'status',
    'retentionLock',
    'snapshots',
    'snapshotsNotExpired',
    'factor7d',
  ],
  'Capacity history': [
    'system',
    'granularity',
    'date',
    'availableGiB',
    'consumedGiB',
    'dataGiB',
    'replGiB',
    'ovhdGiB',
    'cleanedGiB',
  ],
  'File age': ['system', 'ageBucket', 'files', 'spaceGiB'],
  Performance: [
    'system',
    'time',
    'readMBs',
    'writeMBs',
    'replNetInMBs',
    'replNetOutMBs',
    'replPreInMBs',
    'replPreOutMBs',
    'opsPerSec',
  ],
  Replication: [
    'system',
    'ctx',
    'mode',
    'destination',
    'connectionHost',
    'enabled',
    'encryption',
    'state',
    'error',
    'connection',
  ],
  Protection: ['system', 'path', 'lockMode', 'replicated', 'snapshots', 'quotaSet', 'factor7d'],
  'Replication detail': ['system', 'ctx', 'date', 'preCompKB', 'networkKB', 'syncAsOf', 'lagHours'],
  Immutability: ['system', 'governanceMtrees', 'complianceMtrees', 'complianceState', 'cloudTier'],
  'Storage trend': ['system', 'date', 'disk', 'sectors'],
  'Network topology': ['system', 'aggregate', 'member', 'switchName', 'remotePort'],
  'System history': ['system', 'date', 'event', 'fromValue', 'toValue'],
  Certificates: ['system', 'kind', 'subject', 'validUntil'],
  Attention: ['system', 'level', 'category', 'focus', 'rule', 'subject', 'value', 'source'],
  'Failed files': ['file', 'reason'],
  Concerns: ['system', 'category', 'focus', 'severity', 'deduction', 'concern', 'details'],
  CVEs: ['system', 'cve', 'cvss', 'severity', 'published', 'summary', 'url'],
}

const FIFER_TABS = ['Concerns', 'CVEs']

function tabRows(
  f: Facts,
  findings: DeckInput['systems'][number]['analysis']['findings'],
  fifer: DeckInput['systems'][number]['fifer'],
): Record<string, Rows> {
  const cap = (g: string) => (c: Facts['consumptionDaily'][number]) => [
    g,
    c.date,
    c.availableGiB,
    c.consumedGiB,
    c.dataGiB,
    c.replGiB,
    c.ovhdGiB,
    c.cleanedGiB,
  ]
  const alert = (scope: string) => (a: Facts['alerts'][number]) => [
    scope,
    a.id,
    a.postTime,
    a.severity,
    a.class,
    a.object,
    a.message,
    a.code,
  ]
  return {
    Alerts: [...f.alerts.map(alert('current')), ...f.alertsHistory.map(alert('history'))],
    Disks: f.disks.map((d) => [
      d.id,
      d.slot,
      d.model,
      d.firmware,
      d.serial,
      d.capacity,
      d.type,
      d.reallocatedSectors,
      d.temperatureC,
      d.latencyMs,
      d.busyPct,
    ]),
    Enclosures: f.enclosures.map((e) => [
      e.id,
      e.model,
      e.serial,
      e.state,
      e.capacity,
      e.fans && `${e.fans.ok}/${e.fans.total}`,
      e.psus && `${e.psus.ok}/${e.psus.total}`,
      e.maxTempC,
      e.controllers?.map((c) => `${c.name}: ${c.status}`).join('; '),
      e.sasErrors,
    ]),
    Ports: f.ports.map((p) => [
      p.name,
      p.speed,
      p.supportedSpeeds,
      p.linkUp,
      p.adminUp,
      p.state,
      p.mtu,
      p.rxPackets,
      p.txPackets,
      p.rxErrors,
      p.rxDropped,
      p.txErrors,
      p.txDropped,
    ]),
    Licenses: (f.licenses?.entries ?? []).map((l) => [
      l.feature,
      l.capacity,
      l.type,
      l.state,
      l.expiration,
    ]),
    MTrees: f.mtrees.map((m) => [
      m.path,
      m.preCompGiB,
      m.status,
      m.retentionLock,
      m.snapshots?.total,
      m.snapshots?.notExpired,
      m.comp7d?.totalFactor,
    ]),
    'Capacity history': [
      ...f.consumptionDaily.map(cap('daily')),
      ...f.consumptionWeekly.map(cap('weekly')),
    ],
    'File age': (f.fileAge?.buckets ?? []).map((b) => [b.age, b.files, b.spaceGiB]),
    Performance: f.perf.map((p) => [
      p.time,
      p.readMBs,
      p.writeMBs,
      p.replNetInMBs,
      p.replNetOutMBs,
      p.replPreInMBs,
      p.replPreOutMBs,
      p.opsPerSec,
    ]),
    Replication: f.replication.map((r) => [
      r.ctx,
      r.mode,
      r.destination,
      r.connectionHost,
      r.enabled,
      r.encryption,
      r.state,
      r.error,
      r.connection,
    ]),
    Protection: f.mtrees.map((m) => [
      m.path,
      m.lockMode,
      m.replicated,
      m.snapshots?.total,
      m.quotaSet,
      m.comp7d?.totalFactor,
    ]),
    'Replication detail': (f.replicationDetail?.rows ?? []).map((r) => [
      r.ctx,
      r.date,
      r.preCompKB,
      r.networkKB,
      r.syncAsOf,
      r.lagHours,
    ]),
    Immutability: f.immutability
      ? [
          [
            f.immutability.governanceMtrees,
            f.immutability.complianceMtrees,
            f.immutability.complianceState,
            f.immutability.cloudTier,
          ],
        ]
      : [],
    'Network topology': [...(f.network?.aggregates ?? []), ...(f.network?.failovers ?? [])].flatMap(
      (a) =>
        a.members.map((m) => {
          const n = f.network?.neighbors.find((x) => x.port === m)
          return [a.name, m, n?.sysName, n?.remotePort]
        }),
    ),
    Certificates: f.certificates.map((c) => [c.kind, c.subject, c.validUntil]),
    Attention: findings.map((x) => [
      x.level,
      x.category,
      x.focus,
      x.ruleId,
      x.subject,
      x.value,
      x.source,
    ]),
    Concerns: (fifer?.concerns ?? []).map((c) => [
      c.category,
      c.focus,
      c.severity,
      c.deduction,
      c.concern,
      c.details,
    ]),
    CVEs: (fifer?.cves ?? []).map((c) => [c.id, c.cvss, c.severity, c.published, c.summary, c.url]),
  }
}

/** Max string length per column over the first 200 rows, clamped to 8..60. */
function colWidths(aoa: Cell[][]): { wch: number }[] {
  const n = aoa.reduce((m, r) => Math.max(m, r.length), 0)
  return Array.from({ length: n }, (_, c) => ({
    wch: Math.min(60, Math.max(8, ...aoa.slice(0, 200).map((r) => String(r[c] ?? '').length))),
  }))
}

/** Raw annex tab rows: parsed tables split into columns, else one line per row. */
function annexRows(e: AnnexEntry): Cell[][] {
  if (!e.subsections.some((s) => s.tables.length > 0)) return e.lines.map((l) => [l])
  const blocks = e.subsections.map((s) => [
    ...(s.title ? [[s.title]] : []),
    ...s.tables.flatMap((t) => [t.columns, ...t.rows]),
    ...freeLines(s).map((l) => [l]),
  ])
  return blocks.flatMap((b, i) => (i > 0 ? [[], ...b] : b))
}

const CELL_MAX = 32_767 // Excel's per-cell character limit
const CUT = '… [truncated]'

/** Sheet from rows; a string over Excel's cell limit is cut with a visible marker, never dropped. */
const toSheet = (aoa: Cell[][]) =>
  XLSX.utils.aoa_to_sheet(
    aoa.map((r) =>
      r.map((v) =>
        typeof v === 'string' && v.length > CELL_MAX ? v.slice(0, CELL_MAX - CUT.length) + CUT : v,
      ),
    ),
  )

/** Convert the `*GiB` columns to the display unit; empty cells stay empty. */
const toUnit = (cols: (string | undefined)[], rows: Rows, small: (gib: number) => number): Rows =>
  rows.map((r) =>
    r.map((v, i) => (cols[i]?.endsWith('GiB') && typeof v === 'number' ? small(v) : v)),
  )

const perSystem = (tab: string) => tab !== 'Systems' && tab !== 'Failed files'

export function buildWorkbook(input: DeckInput, t: Translate): Uint8Array {
  const data: Record<string, Rows> = Object.fromEntries(Object.keys(COLUMNS).map((k) => [k, []]))
  const raw: [string, AnnexEntry][] = []
  const fmt = makeFmt(input.lang, t, input.units)
  input.systems.forEach((sys, i) => {
    const { history, analysis, fifer } = sys
    const { identity } = history.latest
    const f = analysis.facts
    const host = identity.hostname
    const systems: Rows = [
      [
        history.serial,
        identity.model,
        identity.ddosVersion,
        identity.generatedOn,
        f.capacity?.sizeGiB,
        f.capacity?.usedGiB,
        f.capacity?.usedPct,
        analysis.findings.length,
        identity.uptime,
        f.compression?.totalFactor,
        statusWord(t, systemLevel(sys)),
      ],
    ]
    const trend: Rows = history.digests.flatMap((d) =>
      d.reallocated.map((r) => [d.date, r.disk, r.sectors]),
    )
    for (const [tab, rows] of Object.entries({
      Systems: systems,
      'Storage trend': trend,
      'System history': historyEvents(history.digests).map((e) => [
        e.date,
        t(`capacity.history.event.${e.kind}`),
        e.from,
        e.to,
      ]),
      ...tabRows(
        f,
        analysis.findings.map((x) => ({ ...x, value: findingValue(x, fmt) })),
        fifer,
      ),
    })) {
      // Systems already carries the serial; the others get it so renamed/rebuilt hosts stay distinct.
      // Loop, not push(...rows): thousands of history rows would overflow the call stack.
      for (const r of rows)
        data[tab]?.push(tab === 'Systems' ? [host, ...r] : [host, history.serial, ...r])
    }
    for (const e of planAnnex(history.latest, i)) if (e.sheet) raw.push([e.sheet, e])
  })
  for (const f of input.failedFiles) data['Failed files']?.push([f.file, f.reason])
  const wb = XLSX.utils.book_new()
  const hasFifer = input.systems.some((s) => s.fifer)
  for (const [name, keys] of Object.entries(COLUMNS)) {
    if (!hasFifer && FIFER_TABS.includes(name)) continue
    const cols = perSystem(name) ? [keys[0], 'systemSerial', ...keys.slice(1)] : keys
    const aoa = [
      cols.map((k) => t(`xlsx.${k}`, { unit: fmt.unit.small })),
      ...toUnit(cols, data[name] ?? [], fmt.small),
    ]
    const ws = toSheet(aoa)
    ws['!cols'] = colWidths(aoa)
    ws['!autofilter'] = { ref: `A1:${XLSX.utils.encode_col(cols.length - 1)}${aoa.length}` }
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  for (const [name, e] of raw) {
    const rows = annexRows(e)
    const ws = toSheet(rows)
    ws['!cols'] = colWidths(rows)
    XLSX.utils.book_append_sheet(wb, ws, name)
  }
  return new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx', cellStyles: true }))
}
