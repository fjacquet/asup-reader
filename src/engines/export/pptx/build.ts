import { buildViews, slideOf } from '@engines/views/build'
import PptxGenJS from 'pptxgenjs-plus'
import type { DeckInput, Translate } from '@/types/deck'
import { renderView } from './render'

export async function buildDeck(input: DeckInput, t: Translate): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = input.customer
  const views = buildViews(input, t)
  const at = slideOf(views)
  for (const v of views) renderView(pptx, v, at, t)
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
