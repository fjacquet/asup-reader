import type PptxGenJS from 'pptxgenjs-plus'
import { FONT, THEME } from './theme'

export const LAYOUT_B = {
  chart: { x: 0.5, y: 1.3, w: 6.7, h: 5.2 },
  table: { x: 7.4, y: 1.3, w: 5.43 },
  footnoteY: 6.85,
} as const

/** Largest font (pt) at which `longest` characters fit one line in `wIn` inches (~0.58 em per glyph). */
export const fitFontSize = (longest: number, wIn: number, max: number, min = 9): number =>
  Math.max(min, Math.min(max, Math.floor((wIn * 72) / (Math.max(longest, 1) * 0.58))))

export function addStatusTile(
  slide: PptxGenJS.PresSlide,
  o: {
    x: number
    y: number
    w: number
    h: number
    color: string
    value: string
    label: string
    link?: number
  },
): void {
  const hyperlink = o.link === undefined ? undefined : { slide: o.link }
  slide.addShape('rect', {
    x: o.x,
    y: o.y,
    w: o.w,
    h: o.h,
    fill: { color: THEME.white },
    line: { color: THEME.track, width: 0.75 },
    hyperlink,
  })
  slide.addShape('rect', { x: o.x, y: o.y, w: 0.12, h: o.h, fill: { color: o.color } })
  slide.addText(o.value, {
    x: o.x + 0.25,
    y: o.y + 0.1,
    w: o.w - 0.35,
    h: o.h * 0.55,
    fontFace: FONT,
    fontSize: fitFontSize(o.value.length, o.w - 0.55, 28, 12), // one line, so it never meets the label
    bold: true,
    fit: 'none',
    color: o.color,
    valign: 'middle',
  })
  slide.addText(o.label, {
    x: o.x + 0.25,
    y: o.y + o.h * 0.65,
    w: o.w - 0.35,
    h: o.h * 0.3,
    fontFace: FONT,
    fontSize: 13,
    color: THEME.sub,
    valign: 'top',
  })
}

export function addFootnote(slide: PptxGenJS.PresSlide, text: string): void {
  slide.addText(text, {
    x: 0.5,
    y: LAYOUT_B.footnoteY,
    w: 12.33,
    h: 0.4,
    fontFace: FONT,
    fontSize: 11,
    italic: true,
    color: THEME.sub,
  })
}
