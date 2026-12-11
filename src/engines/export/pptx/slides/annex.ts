import { ANNEX, planAnnex } from '@engines/export/annex'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { addTitledSlide, TABLE_MAX_ROWS } from '../primitives'
import { MONO, SLIDE_H, SLIDE_W, THEME } from '../theme'

function addMono(slide: PptxGenJS.Slide, lines: string[]): void {
  slide.addText(lines.join('\n'), {
    x: 0.5,
    y: 1.5,
    w: SLIDE_W - 1,
    h: SLIDE_H - 1.8,
    valign: 'top',
    fontFace: MONO,
    fontSize: 7,
    color: THEME.darkText,
  })
}

export function addAnnexSlides(
  pptx: PptxGenJS,
  sys: SystemDeckData,
  ctx: SlideCtx,
  systemIndex: number,
): void {
  const { t } = ctx
  const { identity, warnings } = sys.history.latest
  for (const e of planAnnex(sys.history.latest, systemIndex)) {
    const slide = addTitledSlide(pptx, t('annex.title', { section: e.section }), identity.hostname)
    if (e.fits) addMono(slide, e.lines)
    else {
      const preview = e.lines.slice(0, ANNEX.previewLines)
      const colsCut = preview.some((l) => l.length > ANNEX.maxCols)
      const shown = preview.map((l) => l.slice(0, ANNEX.maxCols))
      addMono(slide, [
        ...shown,
        '',
        t(colsCut ? 'annex.cutCols' : 'annex.cut', {
          shown: shown.length,
          total: e.lines.length,
          cols: ANNEX.maxCols,
          sheet: e.sheet ?? '',
        }),
      ])
    }
  }
  const lines =
    warnings.length > 0
      ? warnings.map((w) => (w.section ? `${w.section}: ${w.message}` : w.message))
      : [t('annex.noWarnings')]
  for (let i = 0; i < lines.length; i += TABLE_MAX_ROWS) {
    const slide = addTitledSlide(pptx, t('annex.warningsTitle'), identity.hostname)
    addMono(slide, lines.slice(i, i + TABLE_MAX_ROWS))
  }
}
