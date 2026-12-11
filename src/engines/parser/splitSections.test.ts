import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { splitAsup, splitSubsections } from './splitSections'

const text = readFileSync(new URL('../../test/fixtures/asup-minimal.txt', import.meta.url), 'utf8')
const { preambleLines, sections } = splitAsup(text)
const byName = (n: string) => sections.find((s) => s.name === n)?.subsections ?? []

describe('splitAsup', () => {
  it('splits preamble and sections', () => {
    expect(preambleLines).toContain('Telemetry-Serial: TST0000000001')
    expect(sections.map((s) => s.name)).toEqual([
      'GENERAL INFO',
      'SERVER USAGE',
      'GENERAL STATUS',
      'CLUSTER NOT ENABLED',
      'CLUSTER NOT ENABLED',
    ])
    expect(sections[1]?.startLine).toBe(24)
  })

  it('finds titled subsections', () => {
    expect(byName('GENERAL INFO').map((s) => s.title)).toEqual(['', 'Proactive Disk Check'])
    expect(byName('GENERAL STATUS').map((s) => s.title)).toEqual(['', 'Current Alerts'])
  })

  it('attaches tables', () => {
    const alerts = byName('GENERAL STATUS')[1]
    expect(alerts?.tables).toHaveLength(1)
    expect(alerts?.tables[0]?.rows[0]?.[2]).toBe('WARNING')
    expect(alerts?.tables[0]?.rows[0]?.[5]?.startsWith('EVT-REPL-00006')).toBe(true)
  })

  it('does not treat table separators as underlines', () => {
    const subs = byName('SERVER USAGE')
    expect(subs).toHaveLength(1)
    expect(subs[0]?.title).toBe('')
    expect(subs[0]?.tables).toHaveLength(1)
  })
})

describe('splitSubsections', () => {
  it('accepts an underline shorter than its title', () => {
    const subs = splitSubsections(['SMT Tenant-Unit Show Detailed', '-----------------------', 'x'])
    expect(subs[0]?.title).toBe('SMT Tenant-Unit Show Detailed')
  })
})
