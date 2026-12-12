import { ANNEX } from '@engines/export/annex'
import type PptxGenJS from 'pptxgenjs'
import type { Finding, FindingLevel } from '@/types/facts'
import { FONT, SLIDE_H, SLIDE_W, THEME, ZEBRA } from './theme'

export const TABLE_MAX_ROWS = 12
/** Long cells are cut so a row stays at about 3 lines; the workbook holds the full text. */
const clip = (s: string) => (s.length > ANNEX.cellMax ? `${s.slice(0, ANNEX.cellMax - 1)}…` : s)

export function addTitledSlide(pptx: PptxGenJS, title: string, subtitle?: string): PptxGenJS.Slide {
  const slide = pptx.addSlide()
  slide.background = { color: THEME.lightBg }
  slide.addShape('rect', { x: 0, y: 0, w: SLIDE_W, h: 1.0, fill: { color: THEME.navy } })
  slide.addText(title, {
    x: 0.5,
    y: 0.1,
    w: SLIDE_W - 1,
    h: 0.8,
    fontFace: FONT,
    fontSize: 26,
    bold: true,
    color: THEME.white,
  })
  if (subtitle)
    slide.addText(subtitle, {
      x: 0.5,
      y: 1.05,
      w: SLIDE_W - 1,
      h: 0.4,
      fontFace: FONT,
      fontSize: 14,
      color: THEME.grey,
    })
  return slide
}

export function addTable(
  slide: PptxGenJS.Slide,
  columns: string[],
  rows: string[][],
  opts: {
    y: number
    maxRows: number
    note: (shown: number, total: number) => string
    colors?: (string | undefined)[]
    x?: number
    w?: number
    fontSize?: number
    zebra?: boolean
    noteY?: number
  },
): void {
  const shown = rows.slice(0, opts.maxRows)
  const x = opts.x ?? 0.5
  const w = opts.w ?? SLIDE_W - 1
  const cell = (text: string, o: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({
    text: clip(text),
    options: { fontFace: FONT, fontSize: opts.fontSize ?? 11, color: THEME.darkText, ...o },
  })
  const header = columns.map((c) =>
    cell(c, { bold: true, color: THEME.white, fill: { color: THEME.navy } }),
  )
  const body = shown.map((r, i) =>
    r.map((c, j) => {
      const fill = j === 0 ? opts.colors?.[i] : undefined
      if (fill) return cell(c, { fill: { color: fill }, color: THEME.white, bold: true })
      return cell(c, (opts.zebra ?? true) && i % 2 === 1 ? { fill: { color: ZEBRA } } : {})
    }),
  )
  slide.addTable([header, ...body], {
    x,
    y: opts.y,
    w,
    colW: columns.map(() => w / columns.length),
    border: { type: 'solid', pt: 0.5, color: THEME.ice },
  })
  if (rows.length > shown.length)
    slide.addText(opts.note(shown.length, rows.length), {
      x,
      y: opts.noteY ?? SLIDE_H - 0.6,
      w,
      h: 0.4,
      fontFace: FONT,
      fontSize: 11,
      italic: true,
      color: THEME.grey,
    })
}

export function worstLevel(findings: Finding[]): FindingLevel | 'ok' {
  if (findings.some((f) => f.level === 'red')) return 'red'
  return findings.some((f) => f.level === 'orange') ? 'orange' : 'ok'
}
