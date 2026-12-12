import { ANNEX, freeLines, planAnnex } from '@engines/export/annex'
import type PptxGenJS from 'pptxgenjs'
import type { SlideCtx, SystemDeckData } from '@/types/deck'
import { addBadge } from '../layout'
import { addTable, addTitledSlide, TABLE_MAX_ROWS } from '../primitives'
import { FONT, SLIDE_H, SLIDE_W, THEME } from '../theme'

const TOP = 1.5
/** Content stops here; the cut note and sheet badge sit below. */
const BOTTOM = SLIDE_H - 1.1
const ROW_H = 0.26
const LINE_H = 0.2
const TITLE_H = 0.3
const W = SLIDE_W - 1

function addText(slide: PptxGenJS.Slide, lines: string[], y: number, h: number): void {
  slide.addText(lines.join('\n'), {
    x: 0.5,
    y,
    w: W,
    h,
    valign: 'top',
    fontFace: FONT,
    fontSize: 9,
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
    const colsCut = e.lines.some((l) => l.length > ANNEX.maxCols)
    const cap = (l: string) => l.slice(0, ANNEX.maxCols)
    if (e.subsections.some((s) => s.tables.length > 0)) {
      let y = TOP
      for (const sub of e.subsections) {
        if (y + TITLE_H > BOTTOM) break
        if (sub.title) {
          slide.addText(sub.title, {
            x: 0.5,
            y,
            w: W,
            h: TITLE_H,
            fontFace: FONT,
            fontSize: 11,
            bold: true,
            color: THEME.navy,
          })
          y += TITLE_H
        }
        for (const tbl of sub.tables) {
          const room = Math.floor((BOTTOM - y) / ROW_H) - 1
          const maxRows = Math.min(room, e.fits ? TABLE_MAX_ROWS * 2 : ANNEX.previewLines)
          if (maxRows < 1) break
          addTable(slide, tbl.columns, tbl.rows, {
            y,
            x: 0.5,
            w: W,
            fontSize: 9,
            zebra: true,
            maxRows,
            noteY: BOTTOM,
            note: (shown, total) => t('annex.cut', { shown, total, sheet: e.sheet ?? '' }),
          })
          y += (Math.min(maxRows, tbl.rows.length) + 1) * ROW_H + 0.1
        }
        const free = freeLines(sub).map(cap)
        const n = Math.min(free.length, Math.floor((BOTTOM - y) / LINE_H), e.fits ? 99 : 3)
        if (n > 0) {
          addText(slide, free.slice(0, n), y, n * LINE_H + 0.1)
          y += n * LINE_H + 0.15
        }
      }
    } else {
      const shown = (e.fits ? e.lines : e.lines.slice(0, ANNEX.previewLines)).map(cap)
      addText(slide, shown, TOP, BOTTOM - TOP)
    }
    if (!e.fits) {
      slide.addText(
        t(colsCut ? 'annex.cutCols' : 'annex.cut', {
          shown: Math.min(e.lines.length, ANNEX.previewLines),
          total: e.lines.length,
          cols: ANNEX.maxCols,
          sheet: e.sheet ?? '',
        }),
        {
          x: 0.5,
          y: BOTTOM + 0.05,
          w: W,
          h: 0.4,
          fontFace: FONT,
          fontSize: 11,
          italic: true,
          color: THEME.grey,
        },
      )
      addBadge(slide, {
        x: 0.5,
        y: BOTTOM + 0.5,
        w: 5,
        text: t('deck.badge.sheet', { sheet: e.sheet ?? '' }),
      })
    }
  }
  const lines =
    warnings.length > 0
      ? warnings.map((w) => (w.section ? `${w.section}: ${w.message}` : w.message))
      : [t('annex.noWarnings')]
  for (let i = 0; i < lines.length; i += TABLE_MAX_ROWS) {
    const slide = addTitledSlide(pptx, t('annex.warningsTitle'), identity.hostname)
    addText(slide, lines.slice(i, i + TABLE_MAX_ROWS), TOP, SLIDE_H - TOP - 0.3)
  }
}
