import { splitSubsections } from '@engines/parser/splitSections'
import { statusWord, worstLevel } from '@engines/views/helpers'
import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { createT } from '@/i18n'
import { minimalSystem, richSystem } from '@/test/deck'
import { fiferSystem } from '@/test/fifer'
import type { SnapshotDigest, Subsection } from '@/types/asup'
import type { DeckInput } from '@/types/deck'
import { freeLines, planAnnex } from '../annex'
import { buildWorkbook } from './build'

const TABS = [
  'Systems',
  'Alerts',
  'Disks',
  'Enclosures',
  'Ports',
  'Licenses',
  'MTrees',
  'Capacity history',
  'File age',
  'Performance',
  'Replication',
  'Protection',
  'Replication detail',
  'Immutability',
  'Storage trend',
  'Network topology',
  'System history',
  'Certificates',
  'Attention',
  'Failed files',
]
const input = (systems: DeckInput['systems']): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'X',
  lang: 'en',
  annex: true,
  units: 'binary',
  now: new Date('2026-12-11T12:00:00'),
})
const aoa = (wb: XLSX.WorkBook, n: string) =>
  XLSX.utils.sheet_to_json<string[]>(wb.Sheets[n] as XLSX.WorkSheet, { header: 1, blankrows: true })

const hasRow = (rows: string[][], cells: string[]) =>
  rows.some((r) => cells.every((c, i) => String(r[i] ?? '') === c))
function expectPreserved(rows: string[][], subs: Subsection[]) {
  for (const s of subs) {
    if (s.title) expect(rows.some((r) => r[0] === s.title)).toBe(true)
    for (const t of s.tables) {
      expect(hasRow(rows, t.columns)).toBe(true)
      for (const row of t.rows) expect(hasRow(rows, row)).toBe(true)
    }
    for (const l of freeLines(s)) expect(rows.filter((r) => r[0] === l).length).toBeGreaterThan(0)
  }
}

describe('buildWorkbook', () => {
  const rich = richSystem()
  const read = (sys: DeckInput['systems'], lang: 'en' | 'fr' = 'en') =>
    XLSX.read(buildWorkbook(input(sys), createT(lang)), { type: 'array' })

  it('adds Concerns and CVEs tabs only with a fifer system', () => {
    const f = fiferSystem()
    const wb = read([f])
    for (const n of ['Concerns', 'CVEs']) {
      const rows = aoa(wb, n)
      expect(rows.length).toBe(4)
      expect(rows[1]?.[0]).toBe(f.history.latest.identity.hostname)
    }
    expect(read([rich]).SheetNames).not.toContain('Concerns')
    expect(read([rich]).SheetNames).not.toContain('CVEs')
  })

  it('survives a history with over 100k history rows', () => {
    const sys = richSystem()
    const d0 = sys.history.digests[0] as SnapshotDigest
    const n = 130_000
    const digest = {
      ...d0,
      reallocated: Array.from({ length: n }, (_, k) => ({ disk: `d${k}`, sectors: k })),
    }
    const wb = read([{ ...sys, history: { ...sys.history, digests: [digest] } }])
    expect(aoa(wb, 'Storage trend')).toHaveLength(n + 1)
  }, 60_000)

  it('returns a real Uint8Array', () => {
    expect(buildWorkbook(input([rich]), createT('en'))).toBeInstanceOf(Uint8Array)
  })

  it('has the 20 fixed tabs first, valid unique names', () => {
    const wb = read([rich, minimalSystem()])
    expect(wb.SheetNames.slice(0, 20)).toEqual(TABS)
    expect(wb.SheetNames.every((n) => n.length <= 31)).toBe(true)
    expect(new Set(wb.SheetNames).size).toBe(wb.SheetNames.length)
  })

  it('lists every disk and translates headers', () => {
    for (const lang of ['en', 'fr'] as const) {
      const rows = aoa(read([rich], lang), 'Disks')
      expect(rows.length).toBe(rich.analysis.facts.disks.length + 1)
      expect(rows[0]?.[0]).toBe(createT(lang)('xlsx.system'))
      expect(rows[0]?.[0]).not.toBe('xlsx.system')
    }
  })

  it('per-system tabs tell same-hostname systems apart by serial', () => {
    const other = { ...rich, history: { ...rich.history, serial: 'OTHER-SERIAL' } }
    const rows = aoa(read([rich, other]), 'Disks')
    expect(rows[0]?.slice(0, 2)).toEqual(['System', 'System serial'])
    expect(new Set(rows.slice(1).map((r) => r[0])).size).toBe(1)
    expect(new Set(rows.slice(1).map((r) => r[1]))).toEqual(
      new Set([rich.history.serial, 'OTHER-SERIAL']),
    )
  })

  it('MTrees tab carries the 7-day factor', () => {
    const rows = aoa(read([rich]), 'MTrees')
    expect(rows[0]).toContain(createT('en')('xlsx.factor7d'))
    const i = rows[0]?.indexOf(createT('en')('xlsx.factor7d')) ?? -1
    const m = rich.analysis.facts.mtrees.find((x) => x.comp7d?.totalFactor !== undefined)
    expect(rows.some((r) => r[i] === m?.comp7d?.totalFactor)).toBe(true)
  })

  it('Systems tab carries uptime, total factor and status', () => {
    const t = createT('en')
    const rows = aoa(read([rich]), 'Systems')
    for (const k of ['uptime', 'totalFactor', 'status']) expect(rows[0]).toContain(t(`xlsx.${k}`))
    const col = (k: string) => rows[1]?.[rows[0]?.indexOf(t(`xlsx.${k}`)) ?? -1]
    expect(col('uptime')).toBe(rich.history.latest.identity.uptime)
    expect(col('totalFactor')).toBe(rich.analysis.facts.compression?.totalFactor)
    expect(col('status')).toBe(statusWord(t, worstLevel(rich.analysis.findings)))
  })

  it('Failed files tab lists every failed file', () => {
    const failedFiles = Array.from({ length: 10 }, (_, i) => ({
      file: `bad${i}.txt`,
      reason: 'not-asup' as const,
    }))
    const wb = XLSX.read(buildWorkbook({ ...input([rich]), failedFiles }, createT('en')), {
      type: 'array',
    })
    const rows = aoa(wb, 'Failed files')
    expect(rows).toHaveLength(11)
    expect(rows[10]).toEqual(['bad9.txt', 'not-asup'])
  })

  it('writes non-fitting annex sections as raw tabs', () => {
    const wb = read([rich])
    for (const e of planAnnex(rich.history.latest, 0).filter((x) => !x.fits)) {
      const rows = aoa(wb, e.sheet ?? '')
      if (!e.subsections.some((x) => x.tables.length > 0)) expect(rows).toHaveLength(e.lines.length)
      else expectPreserved(rows, e.subsections)
    }
  })

  const readStyled = (sys: DeckInput['systems']) =>
    XLSX.read(buildWorkbook(input(sys), createT('en')), { type: 'array', cellStyles: true })
  const withSection = (
    lines: string[],
    subsections: {
      title: string
      lines: string[]
      tables: { columns: string[]; rows: string[][] }[]
    }[],
  ) => {
    const sys = structuredClone(rich)
    sys.history.latest.sections.push({ name: 'Synthetic', startLine: 0, lines, subsections })
    return sys
  }
  const bigTable = {
    columns: ['colA', 'colB', 'colC'],
    rows: Array.from({ length: 60 }, (_, i) => [`a${i}`, `b${i}`, `c${i}`]),
  }
  const synthSheet = (sys: DeckInput['systems']) => {
    const e = planAnnex(sys[0]?.history.latest as never, 0).find((x) => x.section === 'Synthetic')
    return e?.sheet ?? ''
  }

  it('sets widths on every tab and autofilter on fixed tabs only', () => {
    const wb = readStyled([rich, withSection(['x'], [])])
    const raw = wb.SheetNames.slice(13)
    expect(raw.length).toBeGreaterThan(0)
    for (const n of wb.SheetNames) {
      const ws = wb.Sheets[n] as XLSX.WorkSheet
      const cols = ws['!cols'] ?? []
      const range = XLSX.utils.decode_range(ws['!ref'] ?? 'A1')
      expect(cols.length).toBe(range.e.c + 1)
      for (const c of cols) expect(c.wch).toBeGreaterThanOrEqual(8)
      for (const c of cols) expect(c.wch).toBeLessThanOrEqual(60)
      if (TABS.includes(n)) {
        const last = XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: range.e })
        expect(ws['!autofilter']?.ref).toBe(last)
      } else expect(ws['!autofilter']).toBeUndefined()
    }
  })

  it('header-only tab gets a valid autofilter', () => {
    const ws = readStyled([minimalSystem()]).Sheets['Failed files'] as XLSX.WorkSheet
    expect(ws['!autofilter']?.ref).toBe('A1:B1')
  })

  it('splits parsed tables into columns on raw tabs', () => {
    const sys = withSection(
      ['free text'],
      [{ title: 'T', lines: ['free text'], tables: [bigTable] }],
    )
    const name = synthSheet([sys])
    const rows = aoa(read([sys]), name)
    expect(rows.some((r) => r[0] === 'colA' && r[1] === 'colB' && r[2] === 'colC')).toBe(true)
    expect(rows.filter((r) => r[0] === 'free text')).toHaveLength(1)
    expect(rows.some((r) => r[0] === 'T')).toBe(true)
    expect(hasRow(rows, ['a59', 'b59', 'c59'])).toBe(true)
    expectPreserved(rows, sys.history.latest.sections.at(-1)?.subsections ?? [])
  })

  it('keeps a section without tables in one column', () => {
    const sys = withSection(
      Array.from({ length: 40 }, (_, i) => `line ${i}`),
      [],
    )
    const rows = aoa(read([sys]), synthSheet([sys]))
    expect(rows).toHaveLength(40)
    expect(rows.every((r) => r.length === 1)).toBe(true)
  })

  it('handles ragged tables', () => {
    const sys = withSection(
      [],
      [
        {
          title: 'T',
          lines: [],
          tables: [{ columns: ['a'], rows: [['1', '2', '3'], ['4']].concat(bigTable.rows) }],
        },
      ],
    )
    const wb = readStyled([sys])
    expect(wb.Sheets[synthSheet([sys])]?.['!cols']?.length).toBeGreaterThanOrEqual(3)
  })

  it('writes a raw tab with the full text of a fitting section with an over-long cell', () => {
    const lines = ['Id   Name', '--   ----', `1    ${'x'.repeat(100)}`]
    const latest = {
      ...rich.history.latest,
      sections: [{ name: 'LONGCELL', startLine: 0, lines, subsections: splitSubsections(lines) }],
    }
    const sys = { ...rich, history: { ...rich.history, latest } }
    const [e] = planAnnex(latest, 0)
    const rows = aoa(read([sys]), e?.sheet ?? 'missing')
    expect(rows.some((r) => r[1] === 'x'.repeat(100))).toBe(true)
  })

  it('truncates cells over the Excel limit visibly, in raw and regular tabs', () => {
    const big = 'y'.repeat(40_000)
    const lines = [big]
    const latest = {
      ...rich.history.latest,
      sections: [{ name: 'HUGE', startLine: 0, lines, subsections: splitSubsections(lines) }],
    }
    const sys = { ...rich, history: { ...rich.history, latest } }
    const [e] = planAnnex(latest, 0)
    const wb = XLSX.read(
      buildWorkbook(
        { ...input([sys]), failedFiles: [{ file: big, reason: 'not-asup' }] },
        createT('en'),
      ),
      { type: 'array' },
    )
    for (const [tab, row] of [
      [e?.sheet ?? 'missing', 0],
      ['Failed files', 1],
    ] as const) {
      const cell = String(aoa(wb, tab)[row]?.[0])
      expect(cell).toHaveLength(32_767)
      expect(cell.endsWith('[truncated]')).toBe(true)
    }
  })

  describe('units', () => {
    const sys = (sizeGiB?: number) => {
      const b = minimalSystem()
      const capacity = sizeGiB === undefined ? undefined : { sizeGiB, usedGiB: 10, usedPct: 1 }
      const facts = { ...b.analysis.facts, capacity } as typeof b.analysis.facts
      return [{ ...b, analysis: { ...b.analysis, facts } }]
    }
    const build = (systems: DeckInput['systems'], units: DeckInput['units'], lang: 'en' | 'fr') =>
      XLSX.read(buildWorkbook({ ...input(systems), units, lang }, createT(lang)), { type: 'array' })
    const col = (rows: string[][], re: RegExp) => (rows[0] ?? []).findIndex((h) => re.test(h))

    it('decimal converts GiB columns and labels them GB', () => {
      const rows = aoa(build(sys(1000), 'decimal', 'en'), 'Systems')
      const c = col(rows, /^Size/)
      expect(rows[0]?.[c]).toContain('GB')
      expect(rows[1]?.[c]).toBeCloseTo((1000 * 2 ** 30) / 1e9)
    })

    it('binary keeps GiB values and label', () => {
      const rows = aoa(build(sys(1000), 'binary', 'en'), 'Systems')
      const c = col(rows, /^Size/)
      expect(rows[0]?.[c]).toContain('GiB')
      expect(rows[1]?.[c]).toBe(1000)
    })

    it('fr decimal uses Go; missing capacity stays empty', () => {
      const rows = aoa(build(sys(undefined), 'decimal', 'fr'), 'Systems')
      const c = col(rows, /^Taille/)
      expect(rows[0]?.[c]).toContain('Go')
      expect(rows[1]?.[c]).toBeUndefined()
    })
  })
})
