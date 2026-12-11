import PptxGenJS from 'pptxgenjs'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import type { DeckInput, Lang } from '@/types/deck'
import { minimalSystem, richSystem, slideXml, testCtx } from '../../../test/deck'
import { buildDeck } from './build'
import { addAnnexSlides } from './slides/annex'

const input = (systems: DeckInput['systems'], annex: boolean, lang: Lang = 'en'): DeckInput => ({
  systems,
  failedFiles: [],
  customer: 'ACME',
  lang,
  annex,
  now: new Date('2026-12-11T12:00:00'),
})

async function annexCount(sys: DeckInput['systems'][number]): Promise<number> {
  const pptx = new PptxGenJS()
  addAnnexSlides(pptx, sys, testCtx(), 0)
  return slideXml((await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer).length
}

describe('buildDeck', () => {
  it('3 fleet + 13 per-system slides without annex', async () => {
    const buf = await buildDeck(input([richSystem()], false), createT('en'))
    expect(slideXml(buf)).toHaveLength(16)
  })
  it('adds the annex slides when on', async () => {
    const sys = richSystem()
    const buf = await buildDeck(input([sys], true), createT('en'))
    expect(slideXml(buf)).toHaveLength(16 + (await annexCount(sys)))
  })
  it('handles rich + minimal with annex', async () => {
    const buf = await buildDeck(input([richSystem(), minimalSystem()], true), createT('en'))
    const all = slideXml(buf).join('')
    expect(all).toContain(richSystem().history.latest.identity.hostname)
    expect(all).toContain(minimalSystem().history.latest.identity.hostname)
  })
  it.each(['en', 'fr'] as const)('builds in %s', async (lang) => {
    const buf = await buildDeck(input([richSystem()], true, lang), createT(lang))
    expect(buf.byteLength).toBeGreaterThan(0)
  })
})
