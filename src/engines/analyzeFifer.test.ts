import { describe, expect, it } from 'vitest'
import { FIFER_DEFAULT, fiferBytes, fiferSystem } from '@/test/fifer'
import { analyzeFifer } from './analyzeFifer'
import { parseFifer } from './parser/fifer'

describe('analyzeFifer', () => {
  const s = fiferSystem()

  it('synthesizes a one-snapshot history', () => {
    expect(s.history.latest.identity.hostname).toBe('dd-fifer-a')
    expect(s.history.latest.sections).toEqual([])
    expect(s.history.snapshots).toHaveLength(1)
    expect(s.fifer).toBeDefined()
  })
  it('computes capacity analysis', () => {
    expect(s.analysis.facts.capacity?.usedPct).toBe(50)
    expect(s.analysis.capacitySeries.length).toBeGreaterThanOrEqual(1)
  })
  it('raises nothing for topics the export lacks', () => {
    const ids = s.analysis.findings.map((f) => f.ruleId)
    expect(ids.filter((id) => /^(disk|alerts|stability|hardware)\./.test(id))).toEqual([])
  })
  it('still runs rules on provided facts', () => {
    const [header = []] = FIFER_DEFAULT['Mtree Replication'] ?? []
    const val: Record<string, string> = {
      Context: '9',
      Enabled: 'true',
      State: 'disabled',
      Error: 'broken',
    }
    const row = header.map((h) => val[h] ?? '')
    const e = parseFifer('f.xlsx', fiferBytes({ 'Mtree Replication': [header, row] }))
    const ids = analyzeFifer(e, new Date('2026-12-11T12:00:00')).analysis.findings.map(
      (f) => f.ruleId,
    )
    expect(ids).toContain('replication.state')
  })
})
