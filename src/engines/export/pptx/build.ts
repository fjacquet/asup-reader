import { makeFmt } from '@engines/export/format'
import PptxGenJS from 'pptxgenjs'
import type { DeckInput, Translate } from '@/types/deck'
import { addAnnexSlides } from './slides/annex'
import {
  addCapacityNowSlide,
  addCapacityTrendSlide,
  addDiskPerfSlide,
  addPerfSlide,
} from './slides/capacity'
import { addFleetAttention, addFleetOverview, addTitleSlide } from './slides/fleet'
import {
  addAttentionSlide,
  addErrorsSlide,
  addHardwareSlide,
  addReplicationSlide,
  addSecuritySlide,
} from './slides/health'
import { addCyberSlide, addIdentitySlide, addMtreeSlide, addValueSlide } from './slides/value'

export async function buildDeck(input: DeckInput, t: Translate): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = input.customer
  const ctx = { t, fmt: makeFmt(input.lang, t), lang: input.lang, now: input.now }

  addTitleSlide(pptx, input, ctx)
  addFleetOverview(pptx, input, ctx)
  addFleetAttention(pptx, input, ctx)
  for (const sys of input.systems) {
    for (const add of [
      addIdentitySlide,
      addValueSlide,
      addMtreeSlide,
      addCyberSlide,
      addCapacityNowSlide,
      addCapacityTrendSlide,
      addPerfSlide,
      addDiskPerfSlide,
      addReplicationSlide,
      addErrorsSlide,
      addHardwareSlide,
      addSecuritySlide,
      addAttentionSlide,
    ])
      add(pptx, sys, ctx)
  }
  if (input.annex) {
    for (const [i, sys] of input.systems.entries()) addAnnexSlides(pptx, sys, ctx, i)
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
