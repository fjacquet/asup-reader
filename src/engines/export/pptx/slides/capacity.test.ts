import { strFromU8, unzipSync } from 'fflate'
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

const chartName = (files: Record<string, unknown>) =>
  Object.keys(files).find((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)) ?? ''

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

  it('cites sheets as literals and charts the trend in TiB with a unit axis title', async () => {
    const sys = richSystem()
    const pptx = new PptxGenJS()
    addCapacityTrendSlide(pptx, sys, testCtx())
    addDiskPerfSlide(pptx, sys, testCtx())
    const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
    const [trend] = slideXml(buf)
    expect(trend).toContain('sheet Capacity history')
    const files = unzipSync(new Uint8Array(buf))
    const chart = strFromU8(files[chartName(files)] ?? new Uint8Array())
    expect(chart).toContain('TiB')
    const first = sys.analysis.capacitySeries[0]
    const size = sys.analysis.projection?.sizeGiB ?? sys.analysis.facts.capacity?.sizeGiB ?? 0
    const tib = (size - (first?.availableGiB ?? 0)) / 1024
    expect(chart).toContain(`<c:v>${tib}</c:v>`)
    expect(chart).toContain('formatCode="#,##0.0"')
  })

  it('capacity now: doughnut with used/cleanable/free and a table', async () => {
    const sys = richSystem()
    const pptx = new PptxGenJS()
    const ctx = testCtx()
    addCapacityNowSlide(pptx, sys, ctx)
    const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
    const files = unzipSync(new Uint8Array(buf))
    const chart = strFromU8(files[chartName(files)] ?? new Uint8Array())
    expect(chart).toContain('<c:doughnutChart')
    const c = sys.analysis.facts.capacity
    const used = Math.max(0, (c?.usedGiB ?? 0) - (c?.cleanableGiB ?? 0))
    expect(chart).toContain(`<c:v>${used}</c:v>`)
    expect(chart).toContain(`<c:v>${c?.availGiB}</c:v>`)
    const [xml] = slideXml(buf)
    expect(xml).toContain('<a:tbl>')
    expect(xml).toContain(ctx.t('capacity.cleanable'))
  })

  it('trend: used + 80/90 reference series, dashed', async () => {
    const sys = richSystem()
    const pptx = new PptxGenJS()
    addCapacityTrendSlide(pptx, sys, testCtx())
    const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
    const files = unzipSync(new Uint8Array(buf))
    const chart = strFromU8(files[chartName(files)] ?? new Uint8Array())
    const size = sys.analysis.projection?.sizeGiB ?? sys.analysis.facts.capacity?.sizeGiB ?? 0
    expect((chart.match(/<c:ser>/g) ?? []).length).toBe(3)
    expect(chart).toContain(`<c:v>${(size * 0.8) / 1024}</c:v>`)
    expect(chart).toContain(`<c:v>${(size * 0.9) / 1024}</c:v>`)
    expect(chart).toContain('prstDash val="dash"')
    const proj = sys.analysis.projection
    const [xml] = slideXml(buf)
    expect(xml).toContain(proj?.dateFull ? testCtx().fmt.date(proj.dateFull) : 'not enough history')
  })

  it('trend title falls back without projection', async () => {
    const sys = richSystem()
    const xml = await build({ ...sys, analysis: { ...sys.analysis, projection: undefined } })
    expect(xml[1]).toContain('not enough history')
  })

  it('perf: peak in title, peak and average rows', async () => {
    const sys = richSystem()
    const perf = sys.analysis.facts.perf
    const peakW = Math.max(...perf.map((p) => p.writeMBs))
    const xml = await build(sys)
    expect(xml[2]).toContain(testCtx().fmt.num(peakW, 1))
    expect(xml[2]).toContain('Peak')
    expect(xml[2]).toContain('Average')
  })

  it('perf and disk perf keep a slide without data', async () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, perf: [], disks: [] }
    const xml = await build({ ...sys, analysis: { ...sys.analysis, facts } })
    expect(xml).toHaveLength(4)
    expect(xml[2]).toContain('No performance data available')
  })

  it('disk perf: bar chart of disks', async () => {
    const sys = richSystem()
    const pptx = new PptxGenJS()
    addDiskPerfSlide(pptx, sys, testCtx())
    const files = unzipSync(
      new Uint8Array((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer),
    )
    if (sys.analysis.facts.disks.some((d) => d.latencyMs !== undefined))
      expect(strFromU8(files[chartName(files)] ?? new Uint8Array())).toContain('<c:barChart')
  })

  it('does not throw on a minimal system', async () => {
    const xml = await build(minimalSystem())
    expect(xml).toHaveLength(4)
  })
})
