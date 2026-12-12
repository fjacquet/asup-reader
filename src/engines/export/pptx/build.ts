import { makeFmt } from '@engines/export/format'
import { capacityNowView, capacityTrendView, diskPerfView, perfView } from '@engines/views/capacity'
import { DETAIL_KEYS, type DetailKey } from '@engines/views/keys'
import PptxGenJS from 'pptxgenjs'
import type { DeckInput, SlideCtx, SystemDeckData, Translate } from '@/types/deck'
import { renderView } from './render'
import { addAnnexSlides } from './slides/annex'
import { addFleetAttention, addFleetOverview, addTitleSlide } from './slides/fleet'
import {
  addAttentionSlide,
  addErrorsSlide,
  addHardwareSlide,
  addReplicationSlide,
  addSecuritySlide,
} from './slides/health'
import { addSummarySlide } from './slides/summary'
import { addCyberSlide, addIdentitySlide, addMtreeSlide, addValueSlide } from './slides/value'

type Add = (pptx: PptxGenJS, sys: SystemDeckData, ctx: SlideCtx, i: number) => void

const ADDERS: Record<DetailKey, Add> = {
  identity: addIdentitySlide,
  value: addValueSlide,
  mtree: addMtreeSlide,
  cyber: addCyberSlide,
  capacityNow: (pptx, sys, ctx, i) =>
    renderView(pptx, capacityNowView(sys, ctx, i), () => undefined, ctx.t),
  capacityTrend: (pptx, sys, ctx, i) =>
    renderView(pptx, capacityTrendView(sys, ctx, i), () => undefined, ctx.t),
  perf: (pptx, sys, ctx, i) => renderView(pptx, perfView(sys, ctx, i), () => undefined, ctx.t),
  diskPerf: (pptx, sys, ctx, i) =>
    renderView(pptx, diskPerfView(sys, ctx, i), () => undefined, ctx.t),
  replication: addReplicationSlide,
  errors: addErrorsSlide,
  hardware: addHardwareSlide,
  security: addSecuritySlide,
  attention: addAttentionSlide,
}

export async function buildDeck(input: DeckInput, t: Translate): Promise<ArrayBuffer> {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  pptx.title = input.customer
  const ctx = { t, fmt: makeFmt(input.lang, t), lang: input.lang, now: input.now }

  addTitleSlide(pptx, input, ctx)
  addFleetOverview(pptx, input, ctx)
  addFleetAttention(pptx, input, ctx)
  for (const [i, sys] of input.systems.entries()) {
    addSummarySlide(pptx, sys, ctx)
    for (const k of DETAIL_KEYS) ADDERS[k](pptx, sys, ctx, i)
  }
  if (input.annex) {
    for (const [i, sys] of input.systems.entries()) addAnnexSlides(pptx, sys, ctx, i)
  }
  return (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
}
