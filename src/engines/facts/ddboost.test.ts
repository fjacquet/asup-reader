import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractDdBoost } from './ddboost'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))

describe('extractDdBoost', () => {
  const d = extractDdBoost(load('asup-ddboost.txt'))
  it('reads the status and the option table', () => {
    expect(d?.enabled).toBe(true)
    expect(d?.options).toContainEqual({ name: 'virtual-synthetics', value: 'enabled' })
  })
  it('reads storage units with their pre-comp size', () => {
    expect(d?.storageUnits).toEqual([
      { name: 'SU-ALPHA', preCompGiB: 1250.5, status: 'RW', user: 'svc-alpha' },
      { name: 'SU-BETA', preCompGiB: 0, status: 'RO', user: 'svc-beta' },
    ])
  })
  it('reads interface groups and counts', () => {
    expect(d?.ifgroups).toEqual([
      { name: 'IG-A', status: 'enabled', interfaces: 2, clients: 3, replication: 0 },
      { name: 'IG-B', status: 'disabled', interfaces: 1, clients: 0, replication: 1 },
    ])
  })
  it('lists connected clients and the connection ceiling', () => {
    expect(d?.clients.map((c) => c.name)).toEqual([
      'client-one.example.test',
      'client-two.example.test',
    ])
    expect(d?.clients[0]).toMatchObject({ plugin: '7.13.0.0', cpus: 16, memoryMiB: 64000 })
    expect(d?.maxConnections).toBe(1885)
  })
  it('is undefined when the export has no DDBoost section', () => {
    expect(extractDdBoost(load('asup-minimal.txt'))).toBeUndefined()
  })
})
