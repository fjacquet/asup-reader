import { splitSubsections } from '@engines/parser/splitSections'
import { describe, expect, it } from 'vitest'
import { richSystem } from '@/test/deck'
import type { AsupSnapshot } from '@/types/asup'
import { ANNEX, freeLines, planAnnex, sheetName } from './annex'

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

describe('sheetName edge cases', () => {
  it('treats names case-insensitively', () => {
    const used = new Set<string>()
    const a = sheetName('Foo', used)
    const b = sheetName('FOO', used)
    expect(a).toBe('Foo')
    expect(b.toLowerCase()).not.toBe(a.toLowerCase())
  })
  it('strips edge apostrophes and spaces left by the cut', () => {
    expect(sheetName("'abc'", new Set())).toBe('abc')
    const n = sheetName(`${'x'.repeat(30)} y`, new Set())
    expect(n).toBe('x'.repeat(30))
  })
  it('stays within 31 chars for any suffix', () => {
    const used = new Set<string>()
    const long = 'y'.repeat(40)
    for (let i = 0; i < 120; i++) expect(sheetName(long, used).length).toBeLessThanOrEqual(31)
    expect(used.size).toBe(120)
  })
})

describe('planAnnex boundaries', () => {
  it('fits at exactly 30 lines and 160 cols, not beyond', () => {
    const line = (n: number) => 'a'.repeat(n)
    const plan = planAnnex(
      snap({
        l30: Array.from({ length: 30 }, () => 'a'),
        l31: Array.from({ length: 31 }, () => 'a'),
        c160: [line(160)],
        c161: [line(161)],
      }),
      0,
    )
    expect(plan.map((e) => e.fits)).toEqual([true, false, true, false])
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

describe('planAnnex subsections and freeLines', () => {
  it('carries the section subsections', () => {
    const s = richSystem().history.latest
    const plan = planAnnex(s, 0)
    expect(plan.map((e) => e.subsections)).toEqual(s.sections.map((x) => x.subsections))
  })
  it('freeLines keeps only key and total lines of a table block', () => {
    const [sub] = splitSubsections([
      'Mini Show',
      '---------',
      'Mode: fast',
      '',
      'Name   Size',
      '----   ----',
      'a      1',
      'b      2',
      '----   ----',
      'Total: 5',
    ])
    expect(sub?.tables).toHaveLength(1)
    expect(sub && freeLines(sub)).toEqual(['Mode: fast', 'Total: 5'])
  })
  it('freeLines decides by line position, not by cell text found in prose', () => {
    const [sub] = splitSubsections([
      'Mini Show',
      '---------',
      'Version 1.2',
      'Note: abc is enabled',
      'Id   Count',
      '--   -----',
      '1    2',
      '     abc',
      '',
      'Trailing note 12',
    ])
    expect(sub?.tables).toHaveLength(1)
    expect(sub && freeLines(sub)).toEqual([
      'Version 1.2',
      'Note: abc is enabled',
      'Trailing note 12',
    ])
  })

  describe('planAnnex long cells', () => {
    const section = (cell: string) => {
      const lines = ['Id   Name', '--   ----', `1    ${cell}`]
      return { name: 'S', startLine: 0, lines, subsections: splitSubsections(['T', '-', ...lines]) }
    }
    const plan = (cell: string) => planAnnex({ ...snap({}), sections: [section(cell)] }, 0)[0]
    it('a fitting section with a cell over ANNEX.cellMax gets a sheet', () => {
      const e = plan('x'.repeat(ANNEX.cellMax + 1))
      expect(e?.fits).toBe(true)
      expect(e?.sheet).toBeDefined()
    })
    it('a fitting section with short cells has no sheet', () => {
      const e = plan('short')
      expect(e?.fits).toBe(true)
      expect(e?.sheet).toBeUndefined()
    })
  })
})
