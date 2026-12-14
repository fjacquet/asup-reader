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
  it('is unknown, not false, when a context lacks enabled or mode', () => {
    const s = load('asup-resilience.txt')
    const noEnabled = [{ ctx: 1, mode: 'source' }]
    const noMode = [{ ctx: 1, enabled: true }]
    const complete = [{ ctx: 1, mode: 'destination', enabled: true }]
    expect(extractProtection(s, noEnabled)[0]?.replicated).toBe('unknown')
    expect(extractProtection(s, noMode)[0]?.replicated).toBe('unknown')
    expect(extractProtection(s, complete)[0]?.replicated).toBe(false)
  })
  it('is undefined without a Replication Status section', () => {
    const s = load('asup-resilience.txt')
    for (const sec of s.sections)
      sec.subsections = sec.subsections.filter((x) => x.title !== 'Replication Status')
    const r = extractProtection(s, [])
    expect(r.length).toBeGreaterThan(0)
    expect(r.every((x) => x.replicated === undefined)).toBe(true)
  })
  it('leaves quotaSet undefined on 7.x, and replicated undefined without replication', () => {
    const x7 = prot('asup-resilience-7x.txt')
    expect(x7.length).toBeGreaterThan(0)
    expect(x7.every((x) => x.quotaSet === undefined)).toBe(true)
    expect(extractProtection(load('asup-minimal.txt'), [])).toEqual([])
    expect(
      prot('asup-rich.txt').every((x) => x.replicated === 'unknown' || x.replicated === false),
    ).toBe(true)
  })
})

describe('cloud tier wording', () => {
  const cloud = (line: string) => {
    const snap = load('asup-resilience.txt')
    const sub = snap.sections.flatMap((x) => x.subsections).find((x) => x.title === 'Cloud Status')
    if (sub) sub.lines = [line]
    return extractImmutability(snap)?.cloudTier
  }
  it('is true only on an explicit enabled line, false on disabled, else unknown', () => {
    expect(cloud('Cloud feature is enabled.')).toBe(true)
    expect(cloud('Cloud feature is disabled.')).toBe(false)
    expect(cloud('Cloud unit list is empty')).toBeUndefined()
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
