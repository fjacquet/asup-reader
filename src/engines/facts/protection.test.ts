import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { extractImmutability, extractProtection } from './protection'
import { extractReplication } from './security'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../../test/fixtures/${f}`, import.meta.url), 'utf8'))
const prot = (f: string) => {
  const s = load(f)
  return extractProtection(s, extractReplication(s))
}

describe('extractProtection', () => {
  const m = prot('asup-resilience.txt')
  it('joins lock, replication, snapshots and quota for a protected mtree', () => {
    expect(m.find((x) => x.path === '/data/col1/mtree-a')).toMatchObject({
      lockMode: 'governance',
      replicated: true,
      snapshots: { total: 3, notExpired: 2, expired: 1 },
      quotaSet: true,
    })
  })
  it('is unknown when no context matches, and none/none quota is not set', () => {
    expect(m.find((x) => x.path === '/data/col1/mtree-b')).toMatchObject({
      lockMode: 'none',
      replicated: 'unknown',
      quotaSet: false,
    })
  })
  it('is false when replication data has no enabled source context', () => {
    const s = load('asup-resilience.txt')
    expect(extractProtection(s, [])[0]?.replicated).toBe(false)
  })
  it('leaves quotaSet undefined on 7.x, and replicated undefined without replication', () => {
    expect(prot('asup-resilience-7x.txt').every((x) => x.quotaSet === undefined)).toBe(true)
    expect(extractProtection(load('asup-minimal.txt'), [])).toEqual([])
    expect(
      prot('asup-rich.txt').every((x) => x.replicated === 'unknown' || x.replicated === false),
    ).toBe(true)
  })
})

describe('extractImmutability', () => {
  it('reads lock usage, compliance state and cloud tier', () => {
    expect(extractImmutability(load('asup-resilience.txt'))).toEqual({
      governanceMtrees: 3,
      complianceMtrees: 0,
      complianceState: 'not-configured',
      cloudTier: false,
    })
  })
  it('is undefined on 7.x', () => {
    expect(extractImmutability(load('asup-resilience-7x.txt'))).toBeUndefined()
  })
})
