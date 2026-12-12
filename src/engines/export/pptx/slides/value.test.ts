import { strFromU8, unzipSync } from 'fflate'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { LEVEL_COLOR } from '../theme'
import { addCyberSlide, addIdentitySlide, addMtreeSlide, addValueSlide } from './value'

const adders = [addIdentitySlide, addValueSlide, addMtreeSlide, addCyberSlide]

async function build(sys = richSystem()) {
  const pptx = new PptxGenJS()
  for (const add of adders) add(pptx, sys, testCtx())
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}

const chartName = (files: Record<string, unknown>) =>
  Object.keys(files).find((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n)) ?? ''

describe('value slides', () => {
  it('builds 4 slides with hostname, factor and a chart part', async () => {
    const sys = richSystem()
    const buf = await build(sys)
    const xml = slideXml(buf)
    expect(xml).toHaveLength(4)
    const host = sys.history.latest.identity.hostname
    for (const x of xml) expect(x).toContain(host)
    const factor = testCtx().fmt.factor(sys.analysis.facts.compression?.totalFactor)
    expect(xml.join('')).toContain(factor)
    const files = unzipSync(new Uint8Array(buf))
    const charts = Object.keys(files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))
    expect(charts.length).toBeGreaterThan(0)
    expect(charts.map((c) => strFromU8(files[c] ?? new Uint8Array())).join('')).toContain(
      'barChart',
    )
  })
  it('charts sizes in TiB with the unit in the value axis title', async () => {
    const sys = richSystem()
    const files = unzipSync(new Uint8Array(await build(sys)))
    const chart = strFromU8(files[chartName(files)] ?? new Uint8Array())
    expect(chart).toContain('Size (TiB)')
    const pre = (sys.analysis.facts.compression?.preCompGiB ?? 0) / 1024
    expect(chart).toContain(`<c:v>${pre}</c:v>`)
    expect(chart).toContain('formatCode="#,##0.0"')
  })
  it('does not throw on a minimal system', async () => {
    expect(slideXml(await build(minimalSystem()))).toHaveLength(4)
  })
  it('minimal system: no zero bars, no green on unknown cyber data', async () => {
    const sys = minimalSystem()
    expect(sys.analysis.facts.compression?.preCompGiB).toBeUndefined()
    const buf = await build(sys)
    const files = unzipSync(new Uint8Array(buf))
    expect(Object.keys(files).filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))).toHaveLength(0)
    const xml = slideXml(buf)
    expect(xml[1]).toContain(testCtx().t('common.notAvailable'))
    expect(xml[3]).not.toContain(LEVEL_COLOR.ok)
  })
  it('keeps MTrees without a 7-day factor, shown as N/A', async () => {
    const sys = richSystem()
    const facts = {
      ...sys.analysis.facts,
      mtrees: [{ path: '/data/col1/nofactor', preCompGiB: 1 }],
    }
    const pptx = new PptxGenJS()
    addMtreeSlide(pptx, { ...sys, analysis: { ...sys.analysis, facts } }, testCtx())
    const xml = slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
    expect(xml.join('')).toContain('/data/col1/nofactor')
    expect(xml.join('')).toContain(testCtx().t('common.notAvailable'))
  })
})

describe('value slides, message titles and layout', () => {
  const title = (xml: string) => xml.match(/<a:t>([^<]*)<\/a:t>/)?.[1] ?? ''
  const frameXs = (xml: string) =>
    [...xml.matchAll(/<p:graphicFrame>.*?<a:off x="(\d+)"/gs)].map((m) => Number(m[1]))
  it('puts message titles on the four slides', async () => {
    const sys = richSystem()
    const id = sys.history.latest.identity
    const xml = slideXml(await build(sys))
    expect(title(xml[0] ?? '')).toContain(id.hostname)
    expect(title(xml[0] ?? '')).toContain(id.model)
    const factor = testCtx().fmt.factor(sys.analysis.facts.compression?.totalFactor)
    expect(title(xml[1] ?? '')).toContain(factor)
    expect(title(xml[2] ?? '')).toContain(`${sys.analysis.facts.mtrees.length} MTrees`)
  })
  it('value slide: chart left of the windows table', async () => {
    const xs = frameXs(slideXml(await build())[1] ?? '')
    expect(xs).toHaveLength(2)
    expect(xs[0] ?? 0).toBeLessThan(xs[1] ?? 0)
  })
  it('identity slide has a table and tiles but no chart', async () => {
    const xml = slideXml(await build())[0] ?? ''
    expect(xml).toContain('<a:tbl>')
    expect(xml).not.toContain('c:chart')
  })
  it('cyber slide has a locked/unlocked doughnut', async () => {
    const files = unzipSync(new Uint8Array(await build()))
    const charts = Object.keys(files)
      .filter((n) => /^ppt\/charts\/chart\d+\.xml$/.test(n))
      .map((n) => strFromU8(files[n] ?? new Uint8Array()))
    const d = charts.find((c) => c.includes('<c:doughnutChart'))
    expect(d).toBeDefined()
    expect(d).toContain(testCtx().t('deck.chart.locked'))
    expect(d).toContain(testCtx().t('deck.chart.unlocked'))
  })
  it('minimal system: titles fall back to the topic', async () => {
    const sys = minimalSystem()
    const ctx = testCtx()
    const host = sys.history.latest.identity.hostname
    const topics = ['identity', 'value', 'mtree', 'cyber'].map((k) => ctx.t(`value.${k}.title`))
    slideXml(await build(sys)).forEach((x, i) => {
      if (i === 0) return // identity is always known
      expect(title(x)).toBe(`${host} — ${topics[i]}`)
      expect(x).not.toMatch(/undefined|NaN/)
    })
  })
})
