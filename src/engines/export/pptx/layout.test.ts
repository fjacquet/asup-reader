import { strFromU8, unzipSync } from 'fflate'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { slideXml } from '../../../test/deck'
import { addBadge, addMessageSlide, addStatusTile, levelColor, messageTitle } from './layout'
import { THEME } from './theme'

type Build = (pptx: PptxGenJS) => void
async function render(build: Build): Promise<{ xml: string; rels: string }> {
  const pptx = new PptxGenJS()
  build(pptx)
  const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
  const rels = unzipSync(new Uint8Array(buf))['ppt/slides/_rels/slide1.xml.rels']
  return { xml: slideXml(buf).join(''), rels: strFromU8(rels ?? new Uint8Array()) }
}

describe('messageTitle', () => {
  it('clips to 90 chars with an ellipsis', () => {
    const s = messageTitle('h', 'x'.repeat(200))
    expect(s.length).toBeLessThanOrEqual(90)
    expect(s.endsWith('…')).toBe(true)
  })
})

describe('addMessageSlide', () => {
  it('falls back to the topic, else uses the message', async () => {
    expect((await render((p) => addMessageSlide(p, 'h', undefined, 'Topic'))).xml).toContain(
      'h — Topic',
    )
    expect((await render((p) => addMessageSlide(p, 'h', '78 %', 'Topic'))).xml).toContain(
      'h — 78 %',
    )
  })
})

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

describe('addBadge', () => {
  it('writes its text', async () => {
    const r = await render((p) => addBadge(p.addSlide(), { x: 1, y: 1, w: 3, text: 'BADGE-T' }))
    expect(r.xml).toContain('BADGE-T')
  })
})

describe('levelColor', () => {
  it('is grey when unknown', () => {
    expect(levelColor(undefined)).toBe(THEME.grey)
    expect(levelColor('red')).toBe(THEME.red)
  })
})
