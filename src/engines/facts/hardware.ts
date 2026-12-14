import type { AsupSnapshot } from '@/types/asup'
import type { Disk, DiskFailure, Enclosure, Port, Route } from '@/types/facts'
import { findSubsection, num } from './lookup'

const lines = (snap: AsupSnapshot, title: string): string[] =>
  findSubsection(snap, title)?.lines ?? []

const STATUS_OK = (s: string | undefined) => s?.toLowerCase() === 'ok'
const cols = (l: string) => l.trim().split(/\s{2,}/)
const isRule = (l: string) => /^[-\s]+$/.test(l)

interface Health {
  fans: { ok: number; total: number }
  psus: { ok: number; total: number }
  maxTempC?: number
}

/** Per-enclosure fans, power supplies and temperatures from `Enclosure Show All`. */
function enclosureHealth(snap: AsupSnapshot): Map<string, Health> {
  const out = new Map<string, Health>()
  let cur: Health | undefined
  let mode = ''
  for (const l of lines(snap, 'Enclosure Show All')) {
    const enc = /^Enclosure (\d+)\s*$/.exec(l)
    if (enc?.[1]) {
      cur = { fans: { ok: 0, total: 0 }, psus: { ok: 0, total: 0 } }
      out.set(enc[1], cur)
      mode = ''
      continue
    }
    const head = /^(Fans|Temperature|Power Supply)\s*$/.exec(l)
    if (head?.[1]) {
      mode = head[1]
      continue
    }
    const c = cols(l)
    if (!cur || l.trim() === '' || isRule(l) || c[0] === 'Description') continue
    const status = c[c.length - 1]
    if (mode === 'Fans' && c.length >= 2) {
      cur.fans.total++
      if (STATUS_OK(status)) cur.fans.ok++
    } else if (mode === 'Power Supply' && c.length >= 2) {
      cur.psus.total++
      if (STATUS_OK(status)) cur.psus.ok++
    } else if (mode === 'Temperature') {
      const t = num(/^(-?\d+)\//.exec(c[1] ?? '')?.[1])
      if (t !== undefined) cur.maxTempC = Math.max(cur.maxTempC ?? t, t)
    }
  }
  return out
}

interface Shelf {
  controllers: Map<string, string>
  sasErrors: number
}

/** Shelf controllers and SAS error counters from `Enclosure Show Stats|Controllers N`. */
function shelfControllers(snap: AsupSnapshot): Map<string, Shelf> {
  const out = new Map<string, Shelf>()
  for (const sub of snap.sections.flatMap((s) => s.subsections)) {
    const t = /^Enclosure Show (?:Stats|Controllers) (\d+)$/.exec(sub.title)
    if (!t?.[1]) continue
    let shelf: Shelf | undefined
    let ctrl: string | undefined
    for (const l of sub.lines) {
      const encl = /^Encl(?:osure)? (\d+)\s*$/.exec(l)
      if (encl?.[1] || !shelf) {
        const id = encl?.[1] ?? t[1]
        shelf = out.get(id) ?? { controllers: new Map(), sasErrors: 0 }
        out.set(id, shelf)
        if (encl) continue
      }
      const c = /^(Controller \w+)\s*$/.exec(l)
      if (c?.[1]) {
        ctrl = c[1]
        continue
      }
      const st = /^Status\s+(\S.*?)\s*$/.exec(l)
      if (st?.[1] && ctrl) shelf.controllers.set(ctrl, st[1])
      const e = /^(?:HOST|EXP'N) port\s+(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s*$/.exec(l)
      if (e) shelf.sasErrors += [e[1], e[2], e[3], e[4]].reduce((a, v) => a + Number(v), 0)
    }
  }
  return out
}

export function extractEnclosures(snap: AsupSnapshot): Enclosure[] {
  const health = enclosureHealth(snap)
  const shelves = shelfControllers(snap)
  const out: Enclosure[] = []
  for (const l of lines(snap, 'Enclosure Show Summary')) {
    const m = /^(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s.*?(\d+ Slots)\s*$/.exec(l)
    if (!(m?.[1] && m[2] && m[3] && m[4] && m[5])) continue
    const enc: Enclosure = { id: m[1], model: m[2], serial: m[3], state: m[4], capacity: m[5] }
    const h = health.get(m[1])
    if (h?.fans.total) enc.fans = h.fans
    if (h?.psus.total) enc.psus = h.psus
    if (h?.maxTempC !== undefined) enc.maxTempC = h.maxTempC
    const s = shelves.get(m[1])
    if (s?.controllers.size)
      enc.controllers = [...s.controllers].map(([name, status]) => ({ name, status }))
    if (s?.controllers.size) enc.sasErrors = s.sasErrors
    out.push(enc)
  }
  return out
}

/** Undefined when the subsection is absent; rows use `MM/DD/YY HH:MM:SS enc/disk encSerial diskSerial`. */
export function extractDiskFailures(snap: AsupSnapshot): DiskFailure[] | undefined {
  const sub = findSubsection(snap, 'Disk Show Failure History')
  if (!sub) return undefined
  const out: DiskFailure[] = []
  for (const l of sub.lines) {
    const m = /^(\d\d)\/(\d\d)\/(\d\d)\s+(\d\d:\d\d:\d\d)\s+(\S+)\s+(\S+)\s+(\S+)\s*$/.exec(
      l.trim(),
    )
    if (m?.[1] && m[2] && m[3] && m[4] && m[5] && m[6] && m[7])
      out.push({
        time: `20${m[3]}-${m[1]}-${m[2]}T${m[4]}`,
        disk: m[5],
        encSerial: m[6],
        diskSerial: m[7],
      })
  }
  return out
}

const DISK_ID = /^\d+\.\d+$/

export function extractDisks(snap: AsupSnapshot): Disk[] {
  const disks = new Map<string, Disk>()
  for (const l of lines(snap, 'Disk Show Hardware')) {
    const t = l.trim().split(/\s+/)
    const id = t[0]
    // id slot model... firmware serial capVal capUnit type part
    if (!id || !DISK_ID.test(id) || t.length < 9) continue
    const [firmware, serial, capVal, capUnit, type] = t.slice(-6, -1)
    disks.set(id, {
      id,
      slot: t[1],
      model: t.slice(2, -6).join(' '),
      firmware,
      serial,
      capacity: `${capVal} ${capUnit}`,
      type,
    })
  }
  for (const l of lines(snap, 'Disk Show Reliability-Data')) {
    const m = /^(\d+\.\d+)\s+\S+\s+\S+\s+(\S+)\s+(\S+)\s+C\b/.exec(l.trim())
    const d = m?.[1] ? disks.get(m[1]) : undefined
    if (d) {
      d.reallocatedSectors = num(m?.[2])
      d.temperatureC = num(m?.[3])
    }
  }
  for (const l of lines(snap, 'Disk Show Performance')) {
    const t = l.trim().split(/\s+/)
    const d = t[0] ? disks.get(t[0]) : undefined
    if (d && t.length === 14) {
      d.latencyMs = num(t[11])
      d.busyPct = num(t[13])
    }
  }
  for (const f of extractDiskFailures(snap) ?? []) {
    const d = [...disks.values()].find((x) => x.serial === f.diskSerial)
    if (d) d.failureCount = (d.failureCount ?? 0) + 1
  }
  return [...disks.values()]
}

export function extractPorts(snap: AsupSnapshot): Port[] {
  const cfg = new Map<string, Partial<Port>>()
  let cur: Partial<Port> | undefined
  for (const l of lines(snap, 'Net Show Config')) {
    const h = /^(\S+)\s+Link encap:/.exec(l)
    if (h?.[1]) {
      cur = {}
      cfg.set(h[1], cur)
    }
    if (!cur) continue
    const mtu = /MTU:(\d+)/.exec(l)
    if (mtu) {
      cur.mtu = num(mtu[1])
      cur.adminUp = /^\s*UP\b/.test(l)
    }
    const c = /^\s*(RX|TX) packets:(\d+) errors:(\d+) dropped:(\d+)/.exec(l)
    if (c?.[1] === 'RX') {
      cur.rxPackets = num(c[2])
      cur.rxErrors = num(c[3])
      cur.rxDropped = num(c[4])
    } else if (c?.[1] === 'TX') {
      cur.txPackets = num(c[2])
      cur.txErrors = num(c[3])
      cur.txDropped = num(c[4])
    }
  }
  const out: Port[] = []
  for (const l of lines(snap, 'Net Show Hardware')) {
    // Port Speed Duplex SuppSpeeds(1-2 tokens) HWaddr Physical Link State ...
    const m =
      /^(\S+)\s+(\S+)\s+\S+\s+(.+?)\s+(?:[0-9a-f]{2}:){5}[0-9a-f]{2}\s+\S+\s+(\S+)\s+(\S+)/i.exec(l)
    if (m?.[1] && m[1] !== 'Port')
      out.push({
        name: m[1],
        speed: m[2],
        supportedSpeeds: m[3],
        linkUp: m[4] === 'yes',
        state: m[5],
        ...cfg.get(m[1]),
      })
  }
  return out
}

export function extractRoutes(snap: AsupSnapshot): Route[] {
  const out: Route[] = []
  for (const l of lines(snap, 'Net Route Show Gateway Detailed')) {
    const t = l.trim().split(/\s+/)
    if (t.length === 5 && /^\d+\.\d+\.\d+\.\d+$/.test(t[0] ?? ''))
      out.push({ gateway: t[0] ?? '', source: t[1] ?? '', interfaceAddress: t[3] ?? '' })
  }
  return out
}
