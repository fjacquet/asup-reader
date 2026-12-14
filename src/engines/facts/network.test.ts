import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractCleaning, extractFileAge, extractMemory, extractNetworkTopology } from './network'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))
const res = load('asup-resilience.txt')
const old = load('asup-resilience-7x.txt')

describe('extractNetworkTopology', () => {
  const n = extractNetworkTopology(res)
  it('parses aggregates with space-containing modes and member lists', () => {
    expect(n?.aggregates).toEqual([
      { name: 'veth1', members: ['ethMa', 'ethMb'], mode: 'lacp hash xor-L3L4' },
      { name: 'veth2', members: ['eth3a', 'eth3b', 'eth3c'], mode: 'lacp hash xor-L3L4' },
    ])
  })
  it('empty failover form gives no failovers', () => expect(n?.failovers).toEqual([]))
  it('unrecognised non-empty failover content is left undefined', () => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections
      .flatMap((x) => x.subsections)
      .find((x) => x.title === 'Net Failover Show')
    if (sub) sub.lines = ['Ifname  Other', 'veth9   x']
    expect(extractNetworkTopology(snap)?.failovers).toBeUndefined()
  })
  it('parses LLDP neighbors', () => {
    expect(n?.neighbors).toHaveLength(3)
    expect(n?.neighbors[0]).toEqual({
      port: 'eth3a',
      sysName: 'switch-a',
      remotePort: 'Ethernet1/48',
    })
  })
  it('is undefined when no network subsection exists', () =>
    expect(extractNetworkTopology(old)).toBeUndefined())
})

describe('extractFileAge', () => {
  const f = extractFileAge(res)
  it('parses buckets that sum to totalFiles', () => {
    expect(f?.totalFiles).toBe(5000)
    expect(f?.buckets).toHaveLength(5)
    expect(f?.buckets.reduce((a, b) => a + b.files, 0)).toBe(5000)
    expect(f?.buckets[0]).toEqual({ age: '1 day', files: 1000, spaceGiB: 100.5 })
    expect(f?.buckets[4]?.age).toBe('> 1 year')
  })
  it('is undefined when absent', () => expect(extractFileAge(old)).toBeUndefined())
})

describe('extractCleaning', () => {
  it('parses schedule and throttle', () =>
    expect(extractCleaning(res)).toEqual({ schedule: 'Tue 06:00', throttlePct: 50 }))
  it('is undefined when absent', () => expect(extractCleaning(old)).toBeUndefined())
})

describe('extractMemory', () => {
  it('parses total and available', () =>
    expect(extractMemory(res)).toEqual({ totalMiB: 1159566, availableMiB: 503786 }))
  it('is undefined when absent', () => expect(extractMemory(old)).toBeUndefined())
})
