import type PptxGenJS from 'pptxgenjs'
import type { Translate } from '@/types/deck'
import type { FindingLevel } from '@/types/facts'
import { addTitledSlide } from './primitives'
import { FONT, LEVEL_COLOR, THEME } from './theme'

export const LAYOUT_B = {
  chart: { x: 0.5, y: 1.3, w: 6.7, h: 5.2 },
  table: { x: 7.4, y: 1.3, w: 5.43 },
  footnoteY: 6.85,
} as const

const TITLE_MAX = 90

export const messageTitle = (host: string, message: string): string => {
  const s = `${host} — ${message}`
  return s.length > TITLE_MAX ? `${s.slice(0, TITLE_MAX - 1)}…` : s
}

export function addMessageSlide(
  pptx: PptxGenJS,
  host: string,
  message: string | undefined,
  topic: string,
): PptxGenJS.Slide {
  return addTitledSlide(pptx, messageTitle(host, message ?? topic))
}

export function addStatusTile(
  slide: PptxGenJS.Slide,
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
    line: { color: THEME.ice, width: 0.75 },
    hyperlink,
  })
  slide.addShape('rect', { x: o.x, y: o.y, w: 0.12, h: o.h, fill: { color: o.color } })
  slide.addText(o.value, {
    x: o.x + 0.25,
    y: o.y + 0.1,
    w: o.w - 0.35,
    h: o.h * 0.55,
    fontFace: FONT,
    fontSize: 28,
    bold: true,
    color: o.color,
    valign: 'middle',
    hyperlink,
  })
  slide.addText(o.label, {
    x: o.x + 0.25,
    y: o.y + o.h * 0.65,
    w: o.w - 0.35,
    h: o.h * 0.3,
    fontFace: FONT,
    fontSize: 13,
    color: THEME.grey,
    valign: 'top',
  })
}

export function addBadge(
  slide: PptxGenJS.Slide,
  o: { x: number; y: number; w: number; text: string; color?: string; link?: number },
): void {
  slide.addText(o.text, {
    shape: 'roundRect',
    x: o.x,
    y: o.y,
    w: o.w,
    h: 0.35,
    fill: { color: o.color ?? THEME.teal },
    rectRadius: 0.17,
    fontFace: FONT,
    fontSize: 11,
    bold: true,
    color: THEME.white,
    align: 'center',
    valign: 'middle',
    hyperlink: o.link === undefined ? undefined : { slide: o.link },
  })
}

export function addFootnote(slide: PptxGenJS.Slide, text: string): void {
  slide.addText(text, {
    x: 0.5,
    y: LAYOUT_B.footnoteY,
    w: 12.33,
    h: 0.4,
    fontFace: FONT,
    fontSize: 11,
    italic: true,
    color: THEME.grey,
  })
}

export const statusWord = (t: Translate, level: FindingLevel | 'ok'): string =>
  t(`deck.status.${level}`)

export const levelColor = (level: FindingLevel | 'ok' | undefined): string =>
  level === undefined ? THEME.grey : LEVEL_COLOR[level]
