import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import type { SystemHistory } from '@/types/asup'
import { analyzeSystem } from './analyze'
import { digestSnapshot } from './digest'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../test/fixtures/${f}`, import.meta.url), 'utf8'))
const hist = (...snapshots: ReturnType<typeof load>[]): SystemHistory => ({
  serial: 'x',
  digests: snapshots.map(digestSnapshot),
  latest: snapshots[snapshots.length - 1] as ReturnType<typeof load>,
})
const now = new Date('2026-12-11T12:00:00')

describe('analyzeSystem', () => {
  it('analyses the rich fixture', () => {
    const a = analyzeSystem(hist(load('asup-rich.txt')), now)
    expect(a.facts.mtrees).toHaveLength(6)
    expect(a.facts.perf).toHaveLength(9)
    expect(a.capacitySeries.length).toBeGreaterThanOrEqual(13)
    expect(a.projection?.points).toBeGreaterThanOrEqual(13)
    const ids = a.findings.map((f) => `${f.ruleId}:${f.level}`)
    expect(ids.some((i) => i.startsWith('security.retentionLock'))).toBe(false)
    expect(ids).toContain('alerts.active:orange')
  })

  it('survives the minimal fixture', () => {
    const a = analyzeSystem(hist(load('asup-minimal.txt')), now)
    expect(a.projection).toBeUndefined()
    expect(a.findings.find((f) => f.ruleId === 'alerts.active')?.subject).toBe('m0-450')
  })

  it('builds a compression trend per snapshot', () => {
    const s1 = load('asup-rich.txt')
    const { generatedEpoch: e } = s1.identity
    const s2 = { ...s1, identity: { ...s1.identity, generatedEpoch: e + 86400 } }
    const a = analyzeSystem(hist(s1, s2), now)
    expect(a.compressionTrend).toHaveLength(2)
    expect(a.compressionTrend[0]?.date).not.toBe(a.compressionTrend[1]?.date)
  })
})
