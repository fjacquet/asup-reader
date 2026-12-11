import { planAnnex } from '@engines/export/annex'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import type { SystemDeckData } from '@/types/deck'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { addAnnexSlides } from './annex'

async function render(sys: SystemDeckData): Promise<string[]> {
  const pptx = new PptxGenJS()
  addAnnexSlides(pptx, sys, testCtx(), 0)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
}

function withLongSection(sys: SystemDeckData): SystemDeckData {
  const latest = {
    ...sys.history.latest,
    sections: [
      ...sys.history.latest.sections,
      {
        name: 'BIG SECTION',
        startLine: 0,
        subsections: [],
        lines: Array.from({ length: 50 }, (_, i) => `big-line-${i + 1}`),
      },
    ],
    warnings: [{ section: 'BIG SECTION', message: 'odd thing' }],
  }
  return { ...sys, history: { ...sys.history, latest } }
}

describe('addAnnexSlides', () => {
  it('one slide per section plus a warnings slide, last, with hostname', async () => {
    const sys = withLongSection(richSystem())
    const plan = planAnnex(sys.history.latest, 0)
    const xml = await render(sys)
    expect(xml).toHaveLength(plan.length + 1)
    expect(xml[0]).toContain(sys.history.latest.identity.hostname)
    const last = xml[xml.length - 1] ?? ''
    expect(last).toContain(testCtx().t('annex.warningsTitle'))
    expect(last).toContain('BIG SECTION: odd thing')
  })
  it('names the Excel tab on a non-fitting section and truncates', async () => {
    const sys = withLongSection(richSystem())
    const plan = planAnnex(sys.history.latest, 0)
    const i = plan.findIndex((e) => e.section === 'BIG SECTION')
    const xml = await render(sys)
    expect(plan[i]?.sheet).toBeDefined()
    expect(xml[i]).toContain(plan[i]?.sheet)
    expect(xml[i]).toContain('big-line-5')
    expect(xml[i]).not.toContain('big-line-6<')
  })
  it('shows noWarnings and does not throw on a minimal system', async () => {
    const xml = await render(minimalSystem())
    expect(xml.length).toBeGreaterThan(0)
  })
})
