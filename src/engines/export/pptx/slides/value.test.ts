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
