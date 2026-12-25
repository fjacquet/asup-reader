import { strFromU8, unzipSync } from 'fflate'
import PptxGenJS from 'pptxgenjs-plus'
import { describe, expect, it } from 'vitest'
import { slideXml } from '../../../test/deck'
import { addStatusTile, fitFontSize } from './layout'
import { THEME } from './theme'

type Build = (pptx: PptxGenJS) => void
async function render(build: Build): Promise<{ xml: string; rels: string }> {
  const pptx = new PptxGenJS()
  build(pptx)
  const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
  const rels = unzipSync(new Uint8Array(buf))['ppt/slides/_rels/slide1.xml.rels']
  return { xml: slideXml(buf).join(''), rels: strFromU8(rels ?? new Uint8Array()) }
}

describe('addStatusTile', () => {
  const tile =
    (link?: number): Build =>
    (p) =>
      addStatusTile(p.addSlide(), {
        x: 0.5,
        y: 1,
        w: 2,
        h: 1,
        color: THEME.red,
        value: '3 / 4',
        label: 'Alerts',
        link,
      })
  it('links to a slide when asked', async () => {
    const r = await render(tile(5))
    expect(r.rels).toContain('slide5.xml')
    expect(r.xml).toContain('3 / 4')
  })
  it('has no link by default', async () => {
    expect((await render(tile())).rels).not.toContain('slide5.xml')
  })
})

describe('fitFontSize', () => {
  it('keeps short text at max and shrinks long text within bounds', () => {
    expect(fitFontSize(3, 2.5, 28)).toBe(28)
    const long = fitFontSize(23, 2.5, 28, 12)
    expect(long).toBeLessThan(28)
    expect(long).toBeGreaterThanOrEqual(12)
    expect(fitFontSize(200, 1, 28, 12)).toBe(12)
  })
})
