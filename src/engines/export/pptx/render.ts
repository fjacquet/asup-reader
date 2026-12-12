import { SLIDE_BODY } from '@engines/export/annex'
import type { Chart, Fact, Tile, View, ViewTable } from '@engines/views/types'
import type PptxGenJS from 'pptxgenjs'
import type { Translate } from '@/types/deck'
import { addFootnote, addStatusTile, LAYOUT_B } from './layout'
import { addTable, addTitledSlide, clip } from './primitives'
import { FONT, SLIDE_W, THEME, TONE_COLOR } from './theme'

const { rowH, lineH, titleH } = SLIDE_BODY
const GAP = 0.15
const TILE_H = 1.0
const BODY_BOTTOM = LAYOUT_B.footnoteY - 0.05
const AXIS = { catAxisLabelFontSize: 10, valAxisLabelFontSize: 10 }
const FULL_W = SLIDE_W - 1

/** Tiles wrap at 4 per row, split evenly: 6 tiles give 3 + 3, 5 give 3 + 2. */
function tileRows(tiles: Tile[]): Tile[][] {
  const rows = Math.ceil(tiles.length / 4)
  const per = Math.ceil(tiles.length / Math.max(rows, 1))
  return Array.from({ length: rows }, (_, r) => tiles.slice(r * per, (r + 1) * per))
}

function addTiles(
  slide: PptxGenJS.Slide,
  tiles: Tile[],
  top: number,
  slideOf: (id: string) => number | undefined,
): number {
  const rows = tileRows(tiles)
  rows.forEach((row, r) => {
    const w = (FULL_W - GAP * (row.length - 1)) / row.length
    row.forEach((tile, i) => {
      addStatusTile(slide, {
        x: 0.5 + i * (w + GAP),
        y: top + r * (TILE_H + GAP),
        w,
        h: TILE_H,
        color: TONE_COLOR[tile.tone],
        value: tile.value,
        label: tile.label,
        link: tile.link === undefined ? undefined : slideOf(tile.link),
      })
    })
  })
  return top + rows.length * (TILE_H + GAP)
}

/** pptx draws the first category of a horizontal bar chart at the bottom. */
function addChart(pptx: PptxGenJS, slide: PptxGenJS.Slide, c: Chart, box: object): void {
  const base = { ...box, showLegend: true, legendPos: 'b' as const }
  if (c.kind === 'doughnut') {
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: '',
          labels: c.slices.map((s) => s.label),
          values: c.slices.map((s) => s.value),
        },
      ],
      {
        ...base,
        holeSize: 55,
        chartColors: c.slices.map((s) => TONE_COLOR[s.tone]),
        showPercent: !!c.percent,
        dataLabelFontSize: 11,
      },
    )
    return
  }
  const axis = c.axis ? { showValAxisTitle: true, valAxisTitle: c.axis } : {}
  if (c.kind === 'bar') {
    const flip = c.horizontal
    const order = <T>(xs: T[]): T[] => (flip ? [...xs].reverse() : xs)
    const [only] = c.series
    const perPoint = c.series.length === 1 && only?.tones
    slide.addChart(
      pptx.ChartType.bar,
      c.series.map((s) => ({ name: s.name, labels: order(c.categories), values: order(s.values) })),
      {
        ...base,
        ...AXIS,
        ...axis,
        barDir: c.horizontal ? 'bar' : 'col',
        showLegend: c.series.length > 1,
        chartColors: (perPoint ? order(perPoint) : c.series.map((s) => s.tone)).map(
          (tone) => TONE_COLOR[tone],
        ),
      },
    )
    return
  }
  const group = (dashed: boolean) => {
    const ss = c.series.filter((s) => !!s.dashed === dashed)
    return {
      type: pptx.ChartType.line,
      data: ss.map((s) => ({ name: s.name, labels: c.categories, values: s.values })),
      options: {
        chartColors: ss.map((s) => TONE_COLOR[s.tone]),
        ...(dashed ? { lineDash: 'dash', lineDataSymbol: 'none' } : {}),
      },
    }
  }
  // lineDash is chart-wide in pptxgenjs, so dashed references are a second line group.
  // For multi-type charts pptxgenjs reads the options from the 2nd argument, typed any[].
  slide.addChart(
    [group(false), group(true)].filter((g) => g.data.length > 0) as PptxGenJS.IChartMulti[],
    {
      ...base,
      ...AXIS,
      ...axis,
      catAxisLabelFrequency: String(Math.max(1, Math.ceil(c.categories.length / 12))),
    } as never,
  )
}

/** Rows that fit under `y`, minus the header; a cut table gives up one more row to its note. */
const rowsFit = (y: number, total: number): number => {
  const room = Math.floor((BODY_BOTTOM - y) / rowH) - 1
  return total <= room ? total : Math.max(room - 1, 0)
}

function addViewTable(
  slide: PptxGenJS.Slide,
  tb: ViewTable,
  y: number,
  col: { x: number; w: number },
  t: Translate,
): number {
  const top = tb.title ? y + titleH : y
  const shown = rowsFit(top, tb.rows.length)
  if (shown < 1) return y
  if (tb.title)
    slide.addText(tb.title, {
      ...col,
      y,
      h: titleH,
      fontFace: FONT,
      fontSize: 11,
      bold: true,
      color: THEME.navy,
    })
  addTable(slide, tb.headers, tb.rows, {
    ...col,
    y: top,
    maxRows: shown,
    note: (n, total) => t('common.truncated', { shown: n, total, sheet: tb.sheet ?? '' }),
    noteY: top + (shown + 1) * rowH + 0.05,
    colors: tb.tones?.map((tone) => (tone === undefined ? undefined : TONE_COLOR[tone])),
  })
  return top + (shown + 1) * rowH + (tb.rows.length > shown ? 0.5 : 0.1)
}

/** Two columns, no header: label bold. */
function addFacts(slide: PptxGenJS.Slide, facts: Fact[], y: number, col: { x: number; w: number }) {
  const cell = (text: string, o: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({
    text: clip(text),
    options: { fontFace: FONT, fontSize: 11, color: THEME.darkText, ...o },
  })
  slide.addTable(
    facts.map((f) => [
      cell(f.label, { bold: true }),
      cell(f.value, f.tone ? { color: TONE_COLOR[f.tone], bold: true } : {}),
    ]),
    {
      ...col,
      y,
      colW: [col.w / 2, col.w / 2],
      border: { type: 'solid', pt: 0.5, color: THEME.ice },
    },
  )
  return y + facts.length * rowH + 0.1
}

/** Draws one view on a new slide; every value, tone and order decision is already in the view. */
export function renderView(
  pptx: PptxGenJS,
  view: View,
  slideOf: (id: string) => number | undefined,
  t: Translate,
): void {
  const slide = addTitledSlide(pptx, view.title, view.subtitle)
  const tilesTop = view.subtitle ? 1.5 : 1.2
  const bodyTop = view.tiles.length ? addTiles(slide, view.tiles, tilesTop, slideOf) : tilesTop
  const { chart, table } = LAYOUT_B
  const chartTop = Math.max(chart.y, bodyTop)
  const each = (chart.y + chart.h - chartTop - GAP * (view.charts.length - 1)) / view.charts.length
  view.charts.forEach((c, i) => {
    addChart(pptx, slide, c, {
      x: chart.x,
      w: chart.w,
      y: chartTop + i * (each + GAP),
      h: each,
    })
  })
  const col = view.charts.length ? { x: table.x, w: table.w } : { x: 0.5, w: FULL_W }
  let y = view.charts.length ? Math.max(table.y, bodyTop) : bodyTop
  if (view.text.length) {
    slide.addText(view.text.join('\n'), {
      ...col,
      y,
      h: view.text.length * lineH + 0.15,
      fontFace: FONT,
      fontSize: 11,
      color: THEME.darkText,
      valign: 'top',
    })
    y += view.text.length * lineH + 0.25
  }
  for (const tb of view.tables) y = addViewTable(slide, tb, y, col, t)
  if (view.facts.length) addFacts(slide, view.facts, y, col)
  if (view.notes.length) addFootnote(slide, view.notes.join('\n'))
}
