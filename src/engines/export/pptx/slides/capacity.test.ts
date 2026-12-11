import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, slideXml, testCtx } from '@/test/deck'
import {
  addCapacityNowSlide,
  addCapacityTrendSlide,
  addDiskPerfSlide,
  addPerfSlide,
} from './capacity'

async function build(sys: ReturnType<typeof richSystem>) {
  const pptx = new PptxGenJS()
  const ctx = testCtx()
  for (const add of [addCapacityNowSlide, addCapacityTrendSlide, addPerfSlide, addDiskPerfSlide])
    add(pptx, sys, ctx)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
}

describe('capacity slides', () => {
  it('builds 4 slides with hostname and values', async () => {
    const sys = richSystem()
    const xml = await build(sys)
    expect(xml).toHaveLength(4)
    const host = sys.history.latest.identity.hostname
    for (const x of xml) expect(x).toContain(host)
    const cap = sys.analysis.facts.capacity
    expect(xml[0]).toContain(testCtx().fmt.pct(cap?.usedPct))
  })

  it('shows insufficient history without a projection', async () => {
    const sys = richSystem()
    const xml = await build({ ...sys, analysis: { ...sys.analysis, projection: undefined } })
    expect(xml[1]).toContain('Insufficient history')
  })

  it('keeps disks without latency (n/a, last) and counts them in the note', async () => {
    const sys = richSystem()
    const disk = (id: string, latencyMs?: number) => ({ id, latencyMs })
    const disks = [
      disk('NOLAT', undefined),
      disk('SLOW', 9),
      ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((n) => disk(`D${n}`)),
    ]
    const facts = { ...sys.analysis.facts, disks }
    const xml = await build({ ...sys, analysis: { ...sys.analysis, facts } })
    expect(xml[3]).toContain('SLOW')
    expect(xml[3]).toContain('12 of 15')
  })

  it('does not throw on a minimal system', async () => {
    const xml = await build(minimalSystem())
    expect(xml).toHaveLength(4)
  })
})
