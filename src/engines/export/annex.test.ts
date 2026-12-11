import { describe, expect, it } from 'vitest'
import { richSystem } from '@/test/deck'
import type { AsupSnapshot } from '@/types/asup'
import { ANNEX, planAnnex, sheetName } from './annex'

const snap = (sections: Record<string, string[]>): AsupSnapshot => ({
  fileName: 'x',
  preamble: {},
  identity: {} as AsupSnapshot['identity'],
  warnings: [],
  sections: Object.entries(sections).map(([name, lines], i) => ({
    name,
    startLine: i,
    lines,
    subsections: [],
  })),
})

describe('sheetName', () => {
  it('replaces forbidden chars and stays within 31 chars', () => {
    const n = sheetName('A/B:C*?[x]', new Set())
    expect(n).toBe('A-B-C---x-')
    expect(n).not.toMatch(/[/\\?*[\]:]/)
  })
  it('dedupes long names with ~N suffix', () => {
    const used = new Set<string>()
    const long = 'x'.repeat(40)
    const a = sheetName(long, used)
    const b = sheetName(long, used)
    const c = sheetName(long, used)
    expect(new Set([a, b, c]).size).toBe(3)
    for (const n of [a, b, c]) expect(n.length).toBeLessThanOrEqual(31)
    expect(b.endsWith('~2')).toBe(true)
    expect(c.endsWith('~3')).toBe(true)
  })
})

describe('planAnnex', () => {
  it('yields one entry per section in order for the rich fixture', () => {
    const latest = richSystem().history.latest
    const plan = planAnnex(latest, 0)
    expect(plan.map((e) => e.section)).toEqual(latest.sections.map((s) => s.name))
  })
  it('applies the fit rule and names tabs', () => {
    const plan = planAnnex(
      snap({
        long: Array.from({ length: ANNEX.maxLines + 1 }, () => 'a'),
        wide: ['x'.repeat(ANNEX.maxCols + 1)],
        short: ['a', 'b', 'c', '', ''],
      }),
      0,
    )
    expect(plan[0]?.fits).toBe(false)
    expect(plan[0]?.sheet?.startsWith('S1 ')).toBe(true)
    expect(plan[1]?.fits).toBe(false)
    expect(plan[1]?.sheet).toBeDefined()
    expect(plan[2]?.fits).toBe(true)
    expect(plan[2]?.lines).toEqual(['a', 'b', 'c'])
    expect(plan[2]?.sheet).toBeUndefined()
  })
})
