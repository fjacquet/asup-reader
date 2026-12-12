import { worstLevel } from '@engines/views/helpers'
import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../../test/deck'
import { addSummarySlide } from './summary'

async function render(sys: ReturnType<typeof richSystem>, lang: 'en' | 'fr' = 'en') {
  const pptx = new PptxGenJS()
  addSummarySlide(pptx, sys, testCtx(lang))
  const xml = slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer)
  expect(xml).toHaveLength(1)
  return xml[0] ?? ''
}

describe('addSummarySlide', () => {
  it('shows host, status word, tile labels, top findings and full-by date', async () => {
    const sys = richSystem()
    const ctx = testCtx()
    const xml = await render(sys)
    expect(xml).toContain(sys.history.latest.identity.hostname)
    expect(xml).toContain(ctx.t(`deck.status.${worstLevel(sys.analysis.findings)}`))
    for (const k of ['capacity', 'compression', 'alerts', 'hardware', 'replication', 'security'])
      expect(xml).toContain(ctx.t(`deck.summary.tile.${k}`))
    const redFirst = (a: { level: string }, b: { level: string }) =>
      Number(b.level === 'red') - Number(a.level === 'red')
    for (const f of [...sys.analysis.findings].sort(redFirst).slice(0, 3))
      expect(xml).toContain(f.subject.replace(/&/g, '&amp;'))
    const full = sys.analysis.projection?.dateFull
    if (full) expect(xml).toContain(ctx.fmt.date(full))
  })
  it('minimal system: n/a tiles, no undefined or NaN', async () => {
    const xml = await render(minimalSystem())
    expect(xml).toContain('n/a')
    expect(xml).not.toMatch(/undefined|NaN/)
  })
  it('unknown lock info is not a "0 / N" security tile', async () => {
    const sys = richSystem()
    const mtrees = [{ name: '/data/a' }, { name: '/data/b' }, { name: '/data/c' }] as never[]
    const facts = {
      ...sys.analysis.facts,
      mtrees,
      security: { ...sys.analysis.facts.security, encryptionEnabled: undefined },
    }
    const xml = await render({ ...sys, analysis: { ...sys.analysis, facts } })
    expect(xml).not.toContain('0 / 3')
  })
  it('unknown failed disks is not "n/a / N"', async () => {
    const sys = richSystem()
    const facts = { ...sys.analysis.facts, diskStates: { total: 240 } }
    const xml = await render({ ...sys, analysis: { ...sys.analysis, facts } })
    expect(xml).not.toContain('n/a / 240')
  })
})
