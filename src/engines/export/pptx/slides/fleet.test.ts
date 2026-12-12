import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { DeckInput } from '@/types/deck'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { statusWord } from '../layout'
import { worstLevel } from '../primitives'
import { LEVEL_COLOR, THEME } from '../theme'
import { addFleetAttention, addFleetOverview, addTitleSlide } from './fleet'

const rich = richSystem()
const minimal = minimalSystem()
const input = (over: Partial<DeckInput> = {}): DeckInput => ({
  systems: [rich, minimal],
  failedFiles: [{ file: 'bad.txt', reason: 'not-asup' }],
  customer: 'Acme Corp',
  lang: 'en',
  annex: false,
  now: new Date('2026-12-11T12:00:00'),
  ...over,
})

async function build(i: DeckInput): Promise<string[]> {
  const pptx = new PptxGenJS()
  const ctx = testCtx()
  addTitleSlide(pptx, i, ctx)
  addFleetOverview(pptx, i, ctx)
  addFleetAttention(pptx, i, ctx)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
}

describe('fleet slides', () => {
  it('builds 3 slides with hostnames, customer and failed files', async () => {
    const xml = await build(input())
    expect(xml).toHaveLength(3)
    expect(xml[0]).toContain('Acme Corp')
    for (const s of [rich, minimal]) expect(xml[1]).toContain(s.history.latest.identity.hostname)
    expect(xml[1]).toContain('bad.txt: not-asup')
    expect(xml[2]).toContain(rich.history.latest.identity.hostname)
  })
  it('colours the rich row with its worst level', async () => {
    const xml = await build(input())
    const color = LEVEL_COLOR[worstLevel(rich.analysis.findings)]
    expect(xml[1]).toContain(`<a:srgbClr val="${color}"/>`)
  })
  it('title slide shows systems and period in status tiles', async () => {
    const xml = (await build(input()))[0] ?? ''
    expect(xml).toContain('2 system(s)')
    expect(xml).toMatch(/Period: \d{4}-\d{2}-\d{2} to/)
    expect(xml).toContain(`<a:srgbClr val="${THEME.teal}"/>`)
    expect(xml).toContain('<a:t>2</a:t>')
  })
  it('overview first column holds the deck.status word, not fleet.level', async () => {
    const xml = (await build(input()))[1] ?? ''
    expect(xml).toContain(
      `<a:t>${statusWord(testCtx().t, worstLevel(rich.analysis.findings))}</a:t>`,
    )
  })
  it('attention rows are coloured by worst level', async () => {
    const xml = (await build(input()))[2] ?? ''
    expect(xml).toContain(`<a:srgbClr val="${LEVEL_COLOR[worstLevel(rich.analysis.findings)]}"/>`)
  })
  it('does not throw on a zero-system deck', async () => {
    expect(await build(input({ systems: [], failedFiles: [] }))).toHaveLength(3)
  })
  it('caps the failed-files footer and cites the Failed files tab', async () => {
    const failedFiles = Array.from({ length: 10 }, (_, i) => ({
      file: `bad${i}.txt`,
      reason: 'not-asup' as const,
    }))
    const xml = (await build(input({ failedFiles })))[1] ?? ''
    expect(xml).toContain('bad0.txt: not-asup')
    expect(xml).not.toContain('bad9.txt')
    expect(xml).toContain('Truncated: 3 of 10')
    expect(xml).toContain('sheet Failed files')
  })
  it('does not throw on a minimal-only fleet without failures', async () => {
    expect(await build(input({ systems: [minimal], failedFiles: [] }))).toHaveLength(3)
  })
  it('truncation notes cite the Systems and Attention tabs', async () => {
    const xml = await build(input({ systems: Array.from({ length: 13 }, () => minimal) }))
    expect(xml[1]).toContain('sheet Systems')
    expect(xml[2]).toContain('sheet Attention')
  })
  it('title date is the local date, not UTC (M3)', async () => {
    const xml = await build(input({ now: new Date(2026, 11, 11, 0, 30) }))
    expect(xml[0]).toContain('Acme Corp - 2026-12-11')
  })
  it('title period prints YYYY-MM-DD from generatedEpoch (M4)', async () => {
    const xml = (await build(input()))[0] ?? ''
    expect(xml).toMatch(/Period: \d{4}-\d{2}-\d{2} to \d{4}-\d{2}-\d{2}/)
    expect(xml).not.toContain('CET')
  })
  it('overview uptime shows only the days part (M4)', async () => {
    const withUptime = (u: string): DeckInput => {
      const s = structuredClone(rich)
      s.history.latest.identity.uptime = u
      return input({ systems: [s] })
    }
    const up = ' 17:49:21 up 148 days, 3:21, 2 users, load average: 0.10'
    expect((await build(withUptime(up)))[1]).toContain('<a:t>148 days</a:t>')
    expect((await build(withUptime(up)))[1]).not.toContain('load average')
    expect((await build(withUptime('up 3:21, 1 user')))[1]).toContain('up 3:21, 1 user')
    expect((await build(withUptime(' 09:00 up 1 day, 2:00, 1 user')))[1]).toContain(
      '<a:t>1 day</a:t>',
    )
  })
})
