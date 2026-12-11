import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { Finding } from '@/types/facts'
import { slideXml } from '../../../test/deck'
import { addTable, addTitledSlide, worstLevel } from './primitives'
import { ZEBRA } from './theme'

async function render(nRows: number): Promise<string> {
  const pptx = new PptxGenJS()
  const slide = addTitledSlide(pptx, 'Title')
  const rows = Array.from({ length: nRows }, (_, i) => [`row-${i + 1}-x`, 'v'])
  addTable(slide, ['A', 'B'], rows, {
    y: 1.5,
    maxRows: 12,
    note: (s, t) => `NOTE ${s}/${t}`,
  })
  const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
  return slideXml(buf).join('')
}

describe('addTable', () => {
  it('truncates at maxRows and adds a note', async () => {
    const xml = await render(20)
    expect(xml).toContain('NOTE 12/20')
    expect(xml).toContain('row-12-x')
    expect(xml).not.toContain('row-13-x')
  })
  it('cuts long cells with an ellipsis', async () => {
    const pptx = new PptxGenJS()
    addTable(addTitledSlide(pptx, 'T'), ['A'], [['x'.repeat(200)]], {
      y: 1.5,
      maxRows: 12,
      note: () => '',
    })
    const xml = slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer).join('')
    expect(xml).not.toContain('x'.repeat(100))
    expect(xml).toContain('…')
  })
  it('adds no note when everything fits', async () => {
    expect(await render(3)).not.toContain('NOTE')
  })
})

describe('addTable layout options', () => {
  const xmlOf = async (zebra?: boolean) => {
    const pptx = new PptxGenJS()
    addTable(addTitledSlide(pptx, 'T'), ['A'], [['r1'], ['r2'], ['r3']], {
      y: 1.5,
      maxRows: 12,
      note: () => '',
      x: 7.4,
      w: 5.43,
      zebra,
    })
    return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer).join('')
  }
  it('honours x and w', async () => {
    const m = /<p:graphicFrame>.*?<a:off x="(\d+)"/s.exec(await xmlOf())
    expect(Math.abs(Number(m?.[1]) - 6766560)).toBeLessThanOrEqual(1)
  })
  it('zebra-fills odd body rows unless disabled', async () => {
    expect(await xmlOf()).toContain(`srgbClr val="${ZEBRA}"`)
    expect(await xmlOf(false)).not.toContain(`srgbClr val="${ZEBRA}"`)
  })
})

describe('worstLevel', () => {
  const f = (level: Finding['level']): Finding => ({
    ruleId: 'r',
    category: 'security',
    focus: 'f',
    level,
    subject: 's',
    value: 'v',
    source: 'x',
  })
  it('ranks findings', () => {
    expect(worstLevel([])).toBe('ok')
    expect(worstLevel([f('orange')])).toBe('orange')
    expect(worstLevel([f('orange'), f('red')])).toBe('red')
  })
})
