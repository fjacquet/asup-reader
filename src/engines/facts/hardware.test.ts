import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import {
  extractDiskFailures,
  extractDisks,
  extractEnclosures,
  extractPorts,
  extractRoutes,
} from './hardware'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))
const rich = load('asup-rich.txt')
const res = load('asup-resilience.txt')
const old = load('asup-resilience-7x.txt')

describe('hardware facts', () => {
  it('enclosures', () => {
    const e = extractEnclosures(rich)
    expect(e).toHaveLength(6)
    expect(e[4]).toEqual({
      id: '5',
      model: 'FS25',
      serial: 'ENCSN00',
      state: 'Online',
      capacity: '25 Slots',
    })
  })
  it('disks', () => {
    const d = extractDisks(rich)
    expect(d).toHaveLength(7)
    expect(d.find((x) => x.id === '1.1')).toMatchObject({
      model: 'KIOXIA KPM7XRUG1T92',
      type: 'SAS-SSD',
      reallocatedSectors: 0,
      temperatureC: 28,
      latencyMs: 0.12,
      busyPct: 1.28,
    })
    const d2 = d.find((x) => x.id === '2.1')
    expect(d2).toMatchObject({ reallocatedSectors: 432, temperatureC: 29 })
    expect(d2?.latencyMs).toBeUndefined()
  })
  it('ports', () => {
    const p = extractPorts(rich)
    expect(p).toHaveLength(8)
    expect(p.find((x) => x.name === 'ethMa')).toMatchObject({
      speed: '10Gb/s',
      linkUp: true,
      state: 'running',
      mtu: 9000,
      rxErrors: 0,
      rxDropped: 262081,
      txDropped: 0,
      adminUp: true,
      rxPackets: 71992822947,
      txPackets: 15344314359,
    })
    expect(p.find((x) => x.name === 'ethMb')?.rxDropped).toBe(170222)
    expect(p.find((x) => x.name === 'eth3a')?.mtu).toBeUndefined()
    expect(p.find((x) => x.name === 'eth3a')?.adminUp).toBeUndefined()
  })
  it('routes', () => {
    const r = extractRoutes(rich)
    expect(r).toHaveLength(4)
    expect(r[0]).toEqual({ gateway: '198.11.1.1', source: 'eth3a', interfaceAddress: '-' })
  })
  it('absent subsections', () => {
    const m = load('asup-minimal.txt')
    expect(extractEnclosures(m)).toEqual([])
    expect(extractDisks(m)).toEqual([])
    expect(extractPorts(m)).toEqual([])
    expect(extractRoutes(m)).toEqual([])
  })
  it('enriches enclosures with fans, psus, temperature and shelf controllers', () => {
    const e = extractEnclosures(res)
    expect(e[0]?.fans).toBeUndefined()
    expect(e[0]?.controllers).toEqual([{ name: 'Controller A', status: 'OK' }])
    // status without an error table: counters unknown, never 0
    expect(e[0]?.sasErrors).toBeUndefined()
    expect(e[1]).toMatchObject({
      id: '2',
      fans: { ok: 2, total: 3 },
      psus: { ok: 1, total: 2 },
      maxTempC: 47,
      controllers: [
        { name: 'Controller A', status: 'OK' },
        { name: 'Controller B', status: 'Degraded' },
      ],
      sasErrors: 6, // Stats and Controllers both carry the table: counted once
    })
  })
  it('leaves enrichment undefined without the subsections', () => {
    expect(extractEnclosures(old)).toEqual([])
  })
  it('disk failure history', () => {
    expect(extractDiskFailures(res)).toEqual([
      { time: '2026-09-29T10:17:29', disk: '3.3', encSerial: 'TSTENC9', diskSerial: 'TSTDISKX' },
      { time: '2026-10-02T08:00:00', disk: '2.1', encSerial: 'TSTENC1', diskSerial: 'TSTDISK1' },
    ])
    expect(extractDiskFailures(old)).toBeUndefined()
  })
  it('failureCount only where a current disk matches by serial', () => {
    const d = extractDisks(res)
    expect(d.find((x) => x.id === '2.1')?.failureCount).toBe(1)
    expect(d.find((x) => x.id === '2.2')?.failureCount).toBeUndefined()
  })
})
