import type { SnapshotDigest } from '@/types/asup'
import type {
  Facts,
  Finding,
  FindingLevel,
  NetworkTopology,
  Projection,
  ReplicationContext,
} from '@/types/facts'
import { RULES, THRESHOLDS as T } from './rules'

const DAY_MS = 86_400_000
const meta = new Map(RULES.map((m) => [m.id, m]))
const has = (list: readonly (string | number)[], v: string | number) => list.includes(v)

// Local-time convention: 'YYYY-MM-DD' and 'YYYY-MM-DDTHH:MM:SS' (no zone) both parse as local, like `now`.
export const daysUntil = (iso: string, now: Date): number =>
  (new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).getTime() - now.getTime()) / DAY_MS

/** Switch (LLDP sysName) shared by every member of an aggregate of 2+ ports; undefined otherwise. */
export function singleSwitch(net: NetworkTopology, members: string[]): string | undefined {
  const names = members.map((m) => net.neighbors.find((n) => n.port === m)?.sysName)
  const first = names[0]
  return members.length >= 2 && first !== undefined && names.every((n) => n === first)
    ? first
    : undefined
}

const byDays = (days: number, orange: number, red: number): FindingLevel | undefined =>
  days < red ? 'red' : days < orange ? 'orange' : undefined

export function evaluateFindings(
  facts: Facts,
  projection: Projection | undefined,
  now: Date,
  history?: { digests: SnapshotDigest[] },
): Finding[] {
  const out: Finding[] = []
  const add = (
    ruleId: string,
    level: FindingLevel,
    subject: string,
    value: string,
    license?: Finding['license'],
  ) => {
    const m = meta.get(ruleId)
    if (m) {
      out.push({
        ruleId,
        category: m.category,
        focus: m.focus,
        level,
        subject,
        value,
        ...(license && { license }),
        source: m.source,
      })
    }
  }

  const { capacity, licenses, security, stability, nvram } = facts

  if (capacity && capacity.usedPct >= T.usedPctOrange) {
    const level = capacity.usedPct >= T.usedPctRed ? 'red' : 'orange'
    add('capacity.used', level, 'system', `${capacity.usedPct}%`)
  }

  if (projection?.dateFull) {
    const level = byDays(
      daysUntil(projection.dateFull, now),
      T.projectionOrangeDays,
      T.projectionRedDays,
    )
    if (level) add('capacity.projection', level, 'system', projection.dateFull)
  }

  if (
    capacity &&
    licenses?.activeTierTiB !== undefined &&
    capacity.sizeGiB > licenses.activeTierTiB * 1024
  ) {
    add(
      'capacity.license',
      'orange',
      'system',
      `${capacity.sizeGiB} GiB > ${licenses.activeTierTiB} TiB`,
      { sizeGiB: capacity.sizeGiB, tierGiB: licenses.activeTierTiB * 1024 },
    )
  }

  for (const m of facts.mtrees) {
    if (m.lockMode === 'none' && m.replicated === false && m.snapshots?.total === 0)
      add('protection.unprotectedMtree', 'orange', m.path, '0')
  }

  const imm = facts.immutability
  if (imm?.governanceMtrees === 0 && imm.complianceMtrees === 0)
    add('immutability.none', 'orange', 'system', '0')

  const net = facts.network
  for (const a of net?.aggregates ?? []) {
    const sw = net && singleSwitch(net, a.members)
    if (sw !== undefined) add('network.singleSwitchAggregate', 'orange', a.name, sw)
  }

  if (
    capacity?.cleanableGiB !== undefined &&
    capacity.usedGiB > 0 &&
    (capacity.cleanableGiB / capacity.usedGiB) * 100 > T.cleaningBehindPct
  ) {
    const pct = +((capacity.cleanableGiB / capacity.usedGiB) * 100).toFixed(1)
    add('capacity.cleaningBehind', 'orange', 'system', `${pct}%`)
  }

  for (const m of facts.mtrees) {
    const f = m.comp7d?.totalFactor
    if (f !== undefined && f < T.minTotalFactor && (m.comp7d?.preCompGiB ?? 0) > 0) {
      add('reduction.mtree', 'orange', m.path, `${f}x`)
    }
  }

  const isDisabled = (c: ReplicationContext) =>
    c.enabled === false || /disabled/i.test(c.error ?? '')
  const disabled = facts.replication.filter(isDisabled).length
  for (const c of facts.replication.filter((x) => !isDisabled(x))) {
    const subject = c.destination ?? `ctx ${c.ctx}`
    if (c.error !== undefined && c.error.toLowerCase() !== 'no error')
      add('replication.state', 'red', subject, c.error)
    else if (c.state !== undefined && c.state.toLowerCase() !== 'normal')
      add('replication.state', 'orange', subject, c.state)
  }
  if (disabled > 0) add('replication.disabled', 'orange', 'system', `${disabled} contexts`)

  for (const c of facts.replication.filter((x) => !isDisabled(x))) {
    const rows = (facts.replicationDetail?.rows ?? []).filter((x) => x.ctx === c.ctx)
    const latest = rows.reduce<(typeof rows)[number] | undefined>(
      (best, x) => (best === undefined || x.date >= best.date ? x : best),
      undefined,
    )
    const lag = latest?.lagHours
    if (lag !== undefined && lag > T.replLagOrangeH)
      add(
        'replication.lag',
        lag > T.replLagRedH ? 'red' : 'orange',
        c.destination ?? `ctx ${c.ctx}`,
        `${lag} h`,
      )
  }

  for (const a of facts.alerts) {
    const sev = a.severity.toUpperCase()
    const red = has(T.redAlertSeverities, sev)
    if (red || sev === 'WARNING')
      add('alerts.active', red ? 'red' : 'orange', a.id, a.message || sev)
  }

  for (const d of facts.disks) {
    if ((d.reallocatedSectors ?? 0) > 0)
      add('disk.reallocated', 'orange', d.id, String(d.reallocatedSectors))
  }

  // Digests inside the window ending at the LAST digest, so old uploads still work.
  const digests = [...(history?.digests ?? [])].sort((a, b) => a.date.localeCompare(b.date))
  const last = digests.at(-1)
  if (last) {
    const from =
      new Date(`${last.date.slice(0, 10)}T00:00:00Z`).getTime() - T.sectorTrendWindowDays * DAY_MS
    const win = digests.filter(
      (d) => new Date(`${d.date.slice(0, 10)}T00:00:00Z`).getTime() >= from,
    )
    for (const { disk, sectors } of last.reallocated) {
      const seen = win.flatMap((d) => d.reallocated.filter((x) => x.disk === disk))
      const first = seen[0]
      if (seen.length >= 2 && first && sectors > first.sectors)
        add('disk.sectorTrend', 'orange', disk, `${first.sectors} → ${sectors}`)
    }
  }

  if ((facts.diskStates?.failed ?? 0) > 0) {
    add('disk.failed', 'red', 'system', String(facts.diskStates?.failed))
  }

  for (const d of facts.disks) {
    const t = d.temperatureC
    if (t !== undefined && t >= T.tempOrangeC) {
      add('disk.temperature', t >= T.tempRedC ? 'red' : 'orange', d.id, `${t} °C`)
    }
  }

  if ((stability.crashesSinceBoot ?? 0) > 0) {
    add('stability.crash', 'orange', 'system', String(stability.crashesSinceBoot))
  }

  const kp = stability.kernelErrorLines.length + stability.pciErrorLines.length
  if (kp > 0) add('stability.kernel', 'orange', 'system', String(kp))

  for (const e of stability.recoveredReadErrors) {
    if (e.total > 0) add('stability.readErrors', 'orange', e.device, String(e.total))
  }

  if (nvram) {
    const badBattery = nvram.batteryStatuses.find((s) => s.toLowerCase() !== 'ok')
    const badErrors =
      nvram.errorsLine !== undefined && !nvram.errorsLine.startsWith(T.nvramCleanPrefix)
    if (badBattery !== undefined || badErrors) {
      add('hardware.nvram', 'orange', 'nvram', badBattery ?? nvram.errorsLine ?? '')
    }
  }

  for (const p of facts.ports) {
    const dropped = (p.rxDropped ?? 0) + (p.txDropped ?? 0)
    const errors = (p.rxErrors ?? 0) + (p.txErrors ?? 0)
    const packets =
      p.rxPackets !== undefined && p.txPackets !== undefined ? p.rxPackets + p.txPackets : undefined
    const ratio = packets ? dropped / packets : undefined
    const noisy = ratio === undefined ? dropped > T.dropsMax : ratio > T.dropsRatio
    if (noisy || errors > 0) {
      const pct = ratio === undefined ? '' : ` (${+(ratio * 100).toFixed(4)}%)`
      add('network.drops', 'orange', p.name, `${dropped} dropped${pct}, ${errors} errors`)
    }
  }
  for (const p of facts.ports)
    if (p.adminUp === true && p.linkUp === false) add('network.linkDown', 'orange', p.name, 'down')
  for (const p of facts.ports) {
    if (p.mtu !== undefined && !has(T.mtuAllowed, p.mtu))
      add('network.mtu', 'orange', p.name, String(p.mtu))
  }

  if (facts.ntp?.enabled === false) add('time.ntp', 'orange', 'system', 'disabled')

  if (security.encryptionEnabled === false)
    add('security.encryption', 'orange', 'system', 'disabled')
  if (security.ddboostFileReplEncryption === false) {
    add('security.ddboostReplEncryption', 'orange', 'system', 'disabled')
  }
  if (security.mfaEnforced === false) add('security.mfa', 'orange', 'system', 'not enforced')

  const insecure = security.servicesEnabled.filter((s) => has(T.insecureServices, s.toLowerCase()))
  if (insecure.length > 0) add('security.insecureServices', 'orange', 'system', insecure.join(', '))

  const tls = security.tlsVersion ? /(\d+(?:\.\d+)?)\s*$/.exec(security.tlsVersion) : null
  if (tls && Number(tls[1]) < T.minTlsVersion)
    add('security.tls', 'red', 'system', security.tlsVersion ?? '')

  for (const c of facts.certificates) {
    if (!c.validUntil) continue
    const level = byDays(daysUntil(c.validUntil, now), T.certOrangeDays, T.certRedDays)
    if (level) add('security.certificate', level, c.subject || c.kind, c.validUntil)
  }

  return out
}
