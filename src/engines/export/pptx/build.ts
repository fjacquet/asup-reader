import { makeFmt } from '@engines/export/format'
import { buildViews, slideOf } from '@engines/views/build'
import PptxGenJS from 'pptxgenjs'
import type { DeckInput, Translate } from '@/types/deck'
import { renderView } from './render'
import { addAnnexSlides } from './slides/annex'

export async function buildDeck(input: DeckInput, t: Translate): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = input.customer
  const views = buildViews(input, t)
  const at = slideOf(views)
  for (const v of views) renderView(pptx, v, at, t)
  // Interim until T6 moves the annex into buildViews.
  if (input.annex) {
    const ctx = { t, fmt: makeFmt(input.lang, t), lang: input.lang, now: input.now }
    for (const [i, sys] of input.systems.entries()) addAnnexSlides(pptx, sys, ctx, i)
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
