import { CHAR_W, rowHeights, SLIDE_BODY } from '@engines/export/annex'
import type { Chart, Fact, Tile, View, ViewTable } from '@engines/views/types'
import type PptxGenJS from 'pptxgenjs-plus'
import type { Translate } from '@/types/deck'
import { addFootnote, addStatusTile, fitFontSize, LAYOUT_B } from './layout'
import { addNote, addTable, addTitledSlide, clip, NOTE_H } from './primitives'
import { FONT, THEME, TONE_COLOR } from './theme'

const { rowH, lineH, titleH } = SLIDE_BODY
const GAP = 0.15
const TILE_H = 1.0
const BODY_BOTTOM = LAYOUT_B.footnoteY - 0.05
const AXIS = { catAxisLabelFontSize: 10, valAxisLabelFontSize: 10 }
const FULL_W = SLIDE_BODY.width
type Box = { x: number; y: number; w: number; h: number }

/** Tiles wrap at 4 per row, split evenly: 6 tiles give 3 + 3, 5 give 3 + 2. */
function tileRows(tiles: Tile[]): Tile[][] {
  const rows = Math.ceil(tiles.length / 4)
  const per = Math.ceil(tiles.length / Math.max(rows, 1))
  return Array.from({ length: rows }, (_, r) => tiles.slice(r * per, (r + 1) * per))
}

function addTiles(
  slide: PptxGenJS.PresSlide,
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

const KEY_H = 0.55
const KEY_MAX = 8
type KeyEntry = { color?: string; label: string }

/** One row of colour swatches with their meaning, at the bottom of `box`; entries share the width. */
function addKey(slide: PptxGenJS.PresSlide, entries: KeyEntry[], box: Box): void {
  const shown = entries.slice(0, KEY_MAX)
  if (shown.length === 0) return
  const w = box.w / shown.length
  const y = box.y + box.h - KEY_H
  shown.forEach((e, i) => {
    const x = box.x + i * w
    if (e.color)
      slide.addShape('rect', {
        x,
        y: y + 0.05,
        w: 0.14,
        h: 0.14,
        fill: { color: e.color },
        line: { color: e.color, width: 0.5 },
      })
    slide.addText(e.label, {
      x: e.color ? x + 0.2 : x,
      y,
      w: w - (e.color ? 0.25 : 0.1),
      h: KEY_H,
      fontFace: FONT,
      fontSize: 10,
      valign: 'top',
      margin: 0,
      color: THEME.sub,
    })
  })
}

const LABEL_W = 2.2
const HEAD_H = 0.35
const VALUE_H = 0.3
const MIN_ROW_H = 0.3

/** Traffic-light grid: a disc per cell with its value under it, column labels above the first row. */
function addLights(
  slide: PptxGenJS.PresSlide,
  c: Extract<Chart, { kind: 'lights' }>,
  box: Box,
  slideOf: (id: string) => number | undefined,
  t: Translate,
): void {
  const labelW = c.rows.some((r) => r.label) ? LABEL_W : 0
  const cw = (box.w - labelW) / c.cols.length
  // Rows shrink to fit down to MIN_ROW_H; the rest is left to the workbook, with a note.
  const room = box.h - HEAD_H
  const fits = c.rows.length * MIN_ROW_H <= room
  const rowsRoom = fits ? room : room - NOTE_H // the note takes the bottom band
  const rows = c.rows.slice(0, fits ? c.rows.length : Math.max(0, Math.floor(rowsRoom / MIN_ROW_H)))
  const rh = Math.min(1.2, rowsRoom / Math.max(rows.length, 1))
  const stacked = rh >= 0.6 + VALUE_H + 0.1 // else the value sits beside the disc
  const d = Math.min(0.6, stacked ? rh - VALUE_H - 0.1 : rh - 0.1)
  if (rows.length < c.rows.length)
    addNote(
      slide,
      c.sheet
        ? t('deck.moreRows', { n: c.rows.length - rows.length, sheet: c.sheet })
        : t('deck.moreSystems', { n: c.rows.length - rows.length }),
      {
        x: box.x,
        y: box.y + box.h - NOTE_H,
        w: box.w,
      },
    )
  const link = (id?: string) => {
    const n = id === undefined ? undefined : slideOf(id)
    return n === undefined ? undefined : { slide: n }
  }
  const text = (s: string, o: PptxGenJS.TextPropsOptions) => {
    slide.addText(s, { fontFace: FONT, fontSize: 12, valign: 'middle', ...o })
  }
  // One size for all headers, so the longest word stays on one line without insets.
  const headSize = fitFontSize(
    Math.max(...c.cols.flatMap((x) => x.split(/\s+/).map((w) => w.length))),
    cw,
    12,
  )
  c.cols.forEach((col, i) => {
    text(col, {
      fontSize: headSize,
      margin: 0,
      x: box.x + labelW + i * cw,
      y: box.y,
      w: cw,
      h: HEAD_H,
      align: 'center',
      color: THEME.sub,
    })
  })
  rows.forEach((row, r) => {
    const y = box.y + HEAD_H + r * rh
    if (row.label)
      text(clip(row.label), {
        x: box.x,
        y,
        w: labelW - 0.1,
        h: d,
        bold: true,
        color: THEME.text,
        hyperlink: link(row.link),
      })
    row.cells.forEach((cell, i) => {
      const x = box.x + labelW + i * cw
      slide.addShape('ellipse', {
        x: stacked ? x + (cw - d) / 2 : x + cw / 2 - d - 0.05,
        y,
        w: d,
        h: d,
        fill: { color: TONE_COLOR[cell.tone] },
        line: { color: TONE_COLOR[cell.tone], width: 0.75 },
        hyperlink: link(cell.link),
      })
      text(cell.value, {
        x: stacked ? x : x + cw / 2,
        y: stacked ? y + d + 0.03 : y + (d - VALUE_H) / 2,
        w: stacked ? cw : cw / 2,
        h: VALUE_H,
        align: stacked ? 'center' : 'left',
        bold: true,
        color: THEME.text,
      })
    })
  })
}

/** pptx draws the first category of a horizontal bar chart at the bottom. */
function addChart(
  pptx: PptxGenJS,
  slide: PptxGenJS.PresSlide,
  c: Chart,
  box: Box,
  slideOf: (id: string) => number | undefined,
  t: Translate,
): void {
  if (c.kind === 'lights') {
    const key = (c.legend ?? []).map((l) => ({
      color: l.tone === undefined ? undefined : TONE_COLOR[l.tone],
      label: l.label,
    }))
    if (key.length === 0) addLights(slide, c, box, slideOf, t)
    else {
      addLights(slide, c, { ...box, h: box.h - KEY_H }, slideOf, t)
      addKey(slide, key, box)
    }
    return
  }
  const base = { ...box, showLegend: true, legendPos: 'b' as const }
  if (c.kind === 'doughnut') {
    slide.addChart(
      pptx.ChartType.doughnut,
      [
        {
          name: '',
          labels: [c.slices.map((s) => s.label)],
          values: c.slices.map((s) => s.value),
        },
      ],
      {
        ...base,
        holeSize: 55,
        chartColors: c.slices.map((s) => TONE_COLOR[s.tone]),
        showPercent: !!c.percent,
        showValue: !c.percent,
        dataLabelColor: THEME.text,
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
    // Colours that vary per point are explained by a key of category swatches.
    const keyed = !!perPoint && new Set(perPoint).size > 1
    const area = keyed ? { ...box, h: box.h - KEY_H } : box
    if (keyed && perPoint)
      addKey(
        slide,
        c.categories.map((name, i) => ({ color: TONE_COLOR[perPoint[i] ?? 'muted'], label: name })),
        box,
      )
    slide.addChart(
      pptx.ChartType.bar,
      c.series.map((s) => ({
        name: s.name,
        labels: [order(c.categories)],
        values: order(s.values),
      })),
      {
        ...base,
        ...area,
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
      data: ss.map((s) => ({ name: s.name, labels: [c.categories], values: s.values })),
      options: {
        chartColors: ss.map((s) => TONE_COLOR[s.tone]),
        ...(dashed ? { lineDash: 'dash', lineDataSymbol: 'none' } : {}),
      },
    }
  }
  // lineDash is chart-wide in pptxgenjs-plus, so dashed references are a second line group.
  // For multi-type charts pptxgenjs-plus reads the options from the 2nd argument, typed as data.
  slide.addChart(
    [group(false), group(true)].filter((g) => g.data.length > 0) as PptxGenJS.IChartMulti[],
    {
      ...base,
      ...AXIS,
      ...axis,
      catAxisLabelFrequency: String(Math.max(1, Math.ceil(c.categories.length / 12))),
    } as unknown as Parameters<typeof slide.addChart>[1], // typed as data, read as options
  )
}

/** How many rows fit in `room`; a cut table gives up rows until its note fits too. */
function rowsFit(heights: number[], room: number): number {
  const sum = (n: number) => heights.slice(0, n).reduce((a, h) => a + h, 0)
  const all = heights.length
  if (sum(all) <= room) return all
  return (
    Array.from({ length: all }, (_, n) => all - 1 - n).find(
      (n) => sum(n) + NOTE_H + 0.05 <= room,
    ) ?? 0
  )
}

/** Fewer rows than this and the table is not worth a header: only its note is drawn. */
const MIN_ROWS = 2

function addViewTable(
  slide: PptxGenJS.PresSlide,
  tb: ViewTable,
  y: number,
  col: { x: number; w: number },
  t: Translate,
  later: number,
): number {
  // One note line is kept free per table still to draw, so none vanishes without a pointer.
  const bottom = BODY_BOTTOM - later * NOTE_H
  const top = tb.title ? y + titleH : y
  const heights = rowHeights(tb.rows, col.w / tb.headers.length)
  const shown = rowsFit(heights, bottom - top - rowH)
  const note = (n: number) =>
    t('common.truncated', { shown: n, total: tb.rows.length, sheet: tb.sheet ?? '' })
  if (shown < Math.min(MIN_ROWS, tb.rows.length)) {
    // No room for a useful table: its note alone.
    addNote(slide, note(0), { x: col.x, y, w: col.w })
    return y + NOTE_H
  }
  const used = top + rowH + heights.slice(0, shown).reduce((a, h) => a + h, 0)
  if (tb.title)
    slide.addText(tb.title, {
      ...col,
      y,
      h: titleH,
      fontFace: FONT,
      fontSize: 11,
      bold: true,
      color: THEME.primary,
    })
  addTable(slide, tb.headers, tb.rows, {
    ...col,
    y: top,
    maxRows: shown,
    note: (n) => note(n),
    noteY: used + 0.05,
    colors: tb.tones?.map((tone) => (tone === undefined ? undefined : TONE_COLOR[tone])),
  })
  return used + (tb.rows.length > shown ? 0.05 + NOTE_H : 0.1)
}

/** Two columns, no header: label bold. */
function addFacts(
  slide: PptxGenJS.PresSlide,
  facts: Fact[],
  y: number,
  col: { x: number; w: number },
) {
  const cell = (text: string, o: PptxGenJS.TableCellProps = {}): PptxGenJS.TableCell => ({
    text: clip(text),
    options: { fontFace: FONT, fontSize: 11, color: THEME.text, ...o },
  })
  const heights = rowHeights(
    facts.map((f) => [f.label, f.value]),
    col.w / 2,
  )
  slide.addTable(
    facts.map((f) => [
      cell(f.label, { bold: true }),
      cell(f.value, f.tone ? { color: TONE_COLOR[f.tone], bold: true } : {}),
    ]),
    {
      ...col,
      y,
      colW: [col.w / 2, col.w / 2],
      rowH: heights,
      border: { type: 'solid', pt: 0.5, color: THEME.track },
    },
  )
  return y + heights.reduce((a, h) => a + h, 0) + 0.1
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
  // Detail tables live in the workbook; only the annex and the title slide still draw them.
  const drawTables = view.kind === 'annex' || view.kind === 'title'
  const wide = !view.facts.length && !view.text.length && !(drawTables && view.tables.length)
  const chartCol = wide ? { x: 0.5, w: FULL_W } : { x: chart.x, w: chart.w }
  const chartTop = Math.max(chart.y, bodyTop)
  const each = (chart.y + chart.h - chartTop - GAP * (view.charts.length - 1)) / view.charts.length
  view.charts.forEach((c, i) => {
    addChart(pptx, slide, c, { ...chartCol, y: chartTop + i * (each + GAP), h: each }, slideOf, t)
  })
  const col = view.charts.length ? { x: table.x, w: table.w } : { x: 0.5, w: FULL_W }
  let y = view.charts.length ? Math.max(table.y, bodyTop) : bodyTop
  if (view.text.length) {
    // Wrapped lines count: a long paragraph must not run into the table below.
    const textH = view.text.reduce(
      (h, l) => h + Math.max(1, Math.ceil((l.length * CHAR_W) / (col.w - 0.1))) * lineH,
      0,
    )
    slide.addText(view.text.join('\n'), {
      ...col,
      y,
      h: textH + 0.15,
      fontFace: FONT,
      fontSize: 11,
      color: THEME.text,
      valign: 'top',
    })
    y += textH + 0.25
  }
  // Facts are bounded (1-5 rows), so they go first; tables take whatever room is left.
  if (view.facts.length) y = addFacts(slide, view.facts, y, col)
  const detail = drawTables
    ? []
    : [...new Set(view.tables.flatMap((tb) => (tb.rows.length ? (tb.sheet ?? []) : [])))]
  if (drawTables)
    view.tables.forEach((tb, k) => {
      y = addViewTable(slide, tb, y, col, t, view.tables.length - 1 - k)
    })
  const foot = [
    ...view.notes,
    ...(detail.length ? [t('deck.detailInExcel', { sheets: detail.join(', ') })] : []),
  ]
  if (foot.length) addFootnote(slide, foot.join('\n'))
}
