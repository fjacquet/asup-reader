import { readFileSync } from 'node:fs'
import { parseAsup } from '@engines/parser/parseAsup'
import { describe, expect, it } from 'vitest'
import { digestSnapshot } from './digest'
import { extractFacts } from './facts'
import { localDay } from './localDay'

const load = (f: string) =>
  parseAsup(f, readFileSync(new URL(`../test/fixtures/${f}`, import.meta.url), 'utf8'))

describe('digestSnapshot', () => {
  const snap = load('asup-rich.txt')
  const facts = extractFacts(snap)
  const d = digestSnapshot(snap)

  it('carries the local day, epoch and capacity', () => {
    expect(d.date).toBe(localDay(snap.identity.generatedEpoch))
    expect(d.epoch).toBe(snap.identity.generatedEpoch)
    expect(d.usedGiB).toBe(facts.capacity?.usedGiB)
    expect(d.sizeGiB).toBe(facts.capacity?.sizeGiB)
    expect(d.totalFactor).toBe(facts.compression?.totalFactor)
    expect(d.alertCount).toBe(facts.alerts.length)
    expect(d.mtrees).toHaveLength(facts.mtrees.length)
    expect(d.uptimeDays).toBe(148)
  })

  it('alertCount is 0 with an empty alerts section, undefined without the section', () => {
    expect(digestSnapshot(load('asup-minimal.txt')).alertCount).toBe(
      extractFacts(load('asup-minimal.txt')).alerts.length,
    )
    const noSection = load('asup-minimal.txt')
    const stripped = {
      ...noSection,
      sections: noSection.sections.map((s) => ({
        ...s,
        subsections: s.subsections.filter((x) => x.title !== 'Current Alerts'),
      })),
    }
    expect(digestSnapshot(stripped).alertCount).toBeUndefined()
  })

  it('stays small', () => {
    expect(JSON.stringify(d).length).toBeLessThan(40_000)
  })

  it('takes the latest replication row per context and only real reallocated counts', () => {
    const ctxs = new Set(facts.replicationDetail?.rows.map((r) => r.ctx))
    expect(d.replLag.map((r) => r.ctx).sort()).toEqual([...ctxs].sort())
    const defined = facts.disks.filter((x) => x.reallocatedSectors !== undefined)
    expect(d.reallocated).toHaveLength(defined.length)
  })

  it('leaves unknowns undefined on the minimal fixture', () => {
    const m = digestSnapshot(load('asup-minimal.txt'))
    expect(m.replLag).toEqual([])
    expect(m.reallocated).toEqual([])
  })

  it('parses sub-day uptime as 0 days', () => {
    const s = structuredClone(snap)
    s.identity.uptime = '06:46:46 up 12:03, 0 users'
    expect(digestSnapshot(s).uptimeDays).toBe(0)
    s.identity.uptime = undefined
    expect(digestSnapshot(s).uptimeDays).toBeUndefined()
  })
})
