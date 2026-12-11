import type { AsupSnapshot } from '@/types/asup'
import type { Disk, Enclosure, Port, Route } from '@/types/facts'
import { findSubsection, num } from './lookup'

const lines = (snap: AsupSnapshot, title: string): string[] =>
  findSubsection(snap, title)?.lines ?? []

export function extractEnclosures(snap: AsupSnapshot): Enclosure[] {
  const out: Enclosure[] = []
  for (const l of lines(snap, 'Enclosure Show Summary')) {
    const m = /^(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s.*?(\d+ Slots)\s*$/.exec(l)
    if (m?.[1] && m[2] && m[3] && m[4] && m[5])
      out.push({ id: m[1], model: m[2], serial: m[3], state: m[4], capacity: m[5] })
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
