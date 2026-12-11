import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { DeckInput } from '@/types/deck'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { worstLevel } from '../primitives'
import { LEVEL_COLOR } from '../theme'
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
  it('does not throw on a minimal-only fleet without failures', async () => {
    expect(await build(input({ systems: [minimal], failedFiles: [] }))).toHaveLength(3)
  })
  it('truncation notes cite the Systems and Attention tabs', async () => {
    const xml = await build(input({ systems: Array.from({ length: 13 }, () => minimal) }))
    expect(xml[1]).toContain('sheet Systems')
    expect(xml[2]).toContain('sheet Attention')
  })
})
