import { ANNEX, SLIDE_BODY } from '@engines/export/annex'
import { emptyView } from '@engines/views/helpers'
import type { Chart, Tile, View } from '@engines/views/types'
import { strFromU8, unzipSync } from 'fflate'
import PptxGenJS from 'pptxgenjs-plus'
import { describe, expect, it } from 'vitest'
import { createT } from '@/i18n'
import { slideXml } from '../../../test/deck'
import { renderView } from './render'
import { FONT, THEME, TONE_COLOR } from './theme'

const t = createT('en')
const EMU = 914400

async function render(view: View, slideOf: (id: string) => number | undefined = () => undefined) {
  const pptx = new PptxGenJS()
  pptx.layout = 'LAYOUT_WIDE'
  renderView(pptx, view, slideOf, t)
  const buf = (await pptx.write({ outputType: 'arraybuffer' })) as ArrayBuffer
  const files = unzipSync(new Uint8Array(buf))
  const charts = Object.keys(files)
    .filter((k) => /^ppt\/charts\/chart\d+\.xml$/.test(k))
    .map((k) => strFromU8(files[k] ?? new Uint8Array()))
  return { xml: slideXml(buf).join(''), charts }
}

// annex by default: the only non-title kind that keeps its tables
const view = (o: Partial<View>): View => ({ ...emptyView('v', 'annex', 'Title'), ...o })
const tile = (value: string, link?: string): Tile => ({
  label: `L${value}`,
  value,
  tone: 'ok',
  link,
})
const bar: Chart = {
  kind: 'bar',
  horizontal: false,
  categories: ['a', 'b'],
  series: [{ name: 's', values: [1, 2], tone: 'accent' }],
}
const offY = (block: string) => Number(/<a:off x="\d+" y="(\d+)"/.exec(block)?.[1])
const blocks = (xml: string, tag: string) => xml.split(tag).slice(1)
const BODY_BOTTOM = 6.8 // footnoteY 6.85 minus 0.05
/** Lowest shape edge (EMU) of the slide body; the title band is at the top, so only bottoms matter. */
const lowest = (xml: string): number =>
  Math.max(
    ...[...xml.matchAll(/<a:off x="\d+" y="(\d+)"\/>\s*<a:ext cx="\d+" cy="(\d+)"/g)].map(
      (m) => Number(m[1]) + Number(m[2]),
    ),
  )

describe('renderView', () => {
  it('renders title, tiles, chart and table in layout B', async () => {
    const r = await render(
      view({
        title: 'Host — 58.0% used',
        tiles: [tile('T-1'), tile('T-2'), tile('T-3')],
        charts: [bar],
        tables: [{ headers: ['HDR-A', 'HDR-B'], rows: [['1', '2']] }],
      }),
    )
    for (const s of ['Host — 58.0% used', 'T-1', 'T-2', 'T-3', 'HDR-A']) expect(r.xml).toContain(s)
    expect(r.xml.match(/<c:chart /g)).toHaveLength(1)
  })

  it('full-width table when there is no chart', async () => {
    const r = await render(view({ tables: [{ headers: ['A'], rows: [['1']] }] }))
    const frame = blocks(r.xml, '<p:graphicFrame>').find((b) => b.includes('a:tbl')) ?? ''
    expect(Number(/<a:ext cx="(\d+)"/.exec(frame)?.[1])).toBeGreaterThan(10 * EMU)
  })

  it('wraps 6 tiles into 2 rows below the subtitle', async () => {
    const tiles = ['1', '2', '3', '4', '5', '6'].map((v) => tile(v, 'x'))
    const r = await render(view({ subtitle: 'Sub', tiles }), () => 2)
    const ys = blocks(r.xml, '<p:sp>')
      .filter((b) => b.includes('hlinksldjump'))
      .map(offY)
    expect(ys).toHaveLength(6)
    expect(Math.min(...ys)).toBeGreaterThanOrEqual(1.5 * EMU)
    expect(new Set(ys).size).toBe(2)
  })

  it('facts render as a 2-column table without header', async () => {
    const r = await render(view({ facts: [{ label: 'TLS', value: 'TLSv1.2' }] }))
    expect(r.xml).toContain('a:tbl')
    expect(r.xml).toContain('TLSv1.2')
    expect(r.xml.indexOf('TLS<')).toBeLessThan(r.xml.indexOf('TLSv1.2'))
    const tbl = r.xml.slice(r.xml.indexOf('<a:tbl>'))
    expect(tbl).not.toContain(`val="1E2761"`)
  })

  it('tile value is not a hyperlink', async () => {
    const r = await render(view({ tiles: [tile('V-9', 'x')] }), () => 5)
    expect(r.xml.match(/hlinksldjump/g)).toHaveLength(1)
    expect(r.xml).not.toMatch(/<a:rPr[^>]*>(?:(?!<\/a:rPr>)[\s\S])*hlinkClick/)
  })

  it('truncation note sits under the last shown row', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => [`row-${i}-x`])
    const r = await render(view({ tables: [{ headers: ['A'], rows, sheet: 'S1' }] }))
    const shown = (r.xml.match(/<a:t>row-/g) ?? []).length
    expect(shown).toBeGreaterThan(0)
    expect(shown).toBeLessThan(40)
    expect(r.xml).toContain(t('common.truncated', { shown, total: 40, sheet: 'S1' }))
    const frame = blocks(r.xml, '<p:graphicFrame>').find((b) => b.includes('a:tbl')) ?? ''
    const note = blocks(r.xml, '<p:sp>').find((b) => b.includes('Truncated')) ?? ''
    expect(offY(note)).toBeGreaterThanOrEqual(offY(frame) + (shown + 1) * SLIDE_BODY.rowH * EMU - 1)
  })

  it('clips long cells at ANNEX.cellMax', async () => {
    const r = await render(view({ tables: [{ headers: ['A'], rows: [['x'.repeat(200)]] }] }))
    expect(r.xml).toContain(`${'x'.repeat(ANNEX.cellMax - 1)}…`)
    expect(r.xml).not.toContain('x'.repeat(ANNEX.cellMax + 1))
  })

  it('renders annex text as proportional font', async () => {
    const r = await render(view({ text: ['para-1'] }))
    expect(r.xml).toContain('para-1')
    expect(r.xml).toContain(`typeface="${FONT}"`)
    expect(r.xml).not.toMatch(/Courier|Consolas/)
  })

  it('doughnut data labels show values in a dark colour, readable on light slices', async () => {
    const slices = [{ label: 'a', value: 3, tone: 'muted' as const }]
    const r = await render(view({ charts: [{ kind: 'doughnut', slices }] }))
    const dl = /<c:dLbls>([\s\S]*?)<\/c:dLbls>/.exec(r.charts[0] ?? '')?.[1] ?? ''
    expect(dl).toContain('<c:showVal val="1"/>')
    expect(dl).toContain(THEME.text)
    expect(dl).not.toContain('FFFFFF')
  })

  it('horizontal bar lists the first category on top', async () => {
    const chart: Chart = { ...bar, kind: 'bar', horizontal: true, categories: ['a', 'b', 'c'] }
    chart.series = [{ name: 's', values: [1, 2, 3], tone: 'accent' }]
    const r = await render(view({ charts: [chart] }))
    const cat = /<c:cat>([\s\S]*?)<\/c:cat>/.exec(r.charts[0] ?? '')?.[1] ?? ''
    expect([...cat.matchAll(/<c:v>([^<]*)<\/c:v>/g)].map((m) => m[1])).toEqual(['c', 'b', 'a'])
  })

  it('per-point tones color each bar', async () => {
    const chart: Chart = {
      ...bar,
      series: [{ name: 's', values: [1, 2], tone: 'accent', tones: ['accent', 'orange'] }],
    }
    const r = await render(view({ charts: [chart] }))
    expect(r.charts[0]).toContain(TONE_COLOR.accent)
    expect(r.charts[0]).toContain(TONE_COLOR.orange)
  })

  it('dashed series render as a second dashed line group', async () => {
    const chart: Chart = {
      kind: 'line',
      categories: ['a', 'b'],
      series: [
        { name: 'used', values: [1, 2], tone: 'accent' },
        { name: 'limit', values: [5, 5], tone: 'red', dashed: true },
      ],
    }
    const r = await render(view({ charts: [chart] }))
    expect(r.charts[0]?.match(/prstDash val="dash"/g)).toHaveLength(1)
  })
})

describe('renderView visual', () => {
  const tbl = [{ headers: ['HDR-X'], rows: [['1']], sheet: 'Replication' }]
  it('detail view draws no table but points to the Excel tab', async () => {
    const r = await render(view({ kind: 'replication', tables: tbl }))
    expect(r.xml).not.toContain('a:tbl')
    expect(r.xml).toContain('Details: Excel tab Replication')
  })

  it('annex keeps tables', async () => {
    const r = await render(view({ kind: 'annex', tables: tbl }))
    expect(r.xml).toContain('a:tbl')
    expect(r.xml).not.toContain('Details: Excel tab')
  })

  it('lights draw one linked ellipse per cell', async () => {
    const tones = ['ok', 'orange', 'red', 'unknown', 'ok', 'orange'] as const
    const cells = tones.map((tone, i) => ({ label: `C${i}`, value: `V${i}`, tone, link: `d${i}` }))
    const chart: Chart = {
      kind: 'lights',
      cols: cells.map((c) => `COL${c.label}`),
      rows: [{ label: '', cells }],
    }
    const r = await render(
      view({ kind: 'summary', charts: [chart] }),
      (id) => Number(id.slice(1)) + 2,
    )
    const discs = blocks(r.xml, '<p:sp>').filter((b) => b.includes('prst="ellipse"'))
    expect(discs).toHaveLength(6)
    discs.forEach((d, i) => {
      expect(d).toContain(TONE_COLOR[tones[i] ?? 'ok'])
      expect(d).toContain('hlinksldjump')
    })
    expect(r.xml).toContain('V3')
    expect(r.xml).toContain('COLC5')
  })

  it('a chart alone takes the full body width', async () => {
    const r = await render(view({ kind: 'replication', charts: [bar] }))
    const frame = blocks(r.xml, '<p:graphicFrame>').find((b) => b.includes('c:chart')) ?? ''
    expect(Number(/<a:ext cx="(\d+)"/.exec(frame)?.[1])).toBe(Math.round(SLIDE_BODY.width * EMU))
  })

  it('line chart legend lists each series once', async () => {
    const chart: Chart = {
      kind: 'line',
      categories: ['a', 'b'],
      series: [
        { name: 'used', values: [1, 2], tone: 'accent' },
        { name: 'limit', values: [5, 5], tone: 'red', dashed: true },
      ],
    }
    const c = (await render(view({ charts: [chart] }))).charts[0] ?? ''
    for (const n of ['used', 'limit'])
      expect(c.match(new RegExp(`<c:tx>[\\s\\S]*?<c:v>${n}</c:v>`, 'g'))).toHaveLength(1)
    expect(c).not.toContain('areaChart')
  })

  it('line chart keeps a legend, dashed reference included', async () => {
    const chart: Chart = {
      kind: 'line',
      categories: ['a', 'b'],
      series: [
        { name: 'used', values: [1, 2], tone: 'accent' },
        { name: 'limit', values: [5, 5], tone: 'red', dashed: true },
      ],
    }
    expect((await render(view({ charts: [chart] }))).charts[0]).toContain('<c:legend>')
  })

  it('a single-series bar coloured per point is explained by a key, not a series legend', async () => {
    const chart: Chart = {
      kind: 'bar',
      horizontal: false,
      categories: ['Alpha', 'Beta'],
      series: [{ name: 's', values: [1, 2], tone: 'accent', tones: ['ok', 'orange'] }],
    }
    const r = await render(view({ kind: 'replication', charts: [chart] }))
    expect(r.xml).toContain('Alpha')
    expect(r.xml).toContain('Beta')
    expect(r.charts[0]).not.toContain('<c:legend>')
  })

  it('a uniform single-series bar has no key', async () => {
    const r = await render(view({ charts: [bar] }))
    expect(r.xml).not.toContain('>a<')
  })

  it('lights with a legend draw its labels inside the body, rows stay above', async () => {
    const chart = {
      ...rowsOf(3),
      legend: [{ tone: 'ok' as const, label: 'LEGEND-OK' }, { label: 'LEGEND-NOTE' }],
    } as Chart
    const r = await render(view({ kind: 'protection', charts: [chart] }), () => 2)
    expect(r.xml).toContain('LEGEND-OK')
    expect(r.xml).toContain('LEGEND-NOTE')
    expect(lowest(r.xml)).toBeLessThanOrEqual(BODY_BOTTOM * EMU)
    const key = blocks(r.xml, '<p:sp>').find((b) => b.includes('LEGEND-OK')) ?? ''
    expect(Math.max(...discYs(r.xml))).toBeLessThan(offY(key))
  })

  const rowsOf = (n: number): Chart => ({
    kind: 'lights',
    cols: ['C'],
    rows: Array.from({ length: n }, (_, i) => ({
      label: `HOST${i}`,
      link: 's',
      cells: [{ label: 'x', value: `V${i}`, tone: 'ok' as const }],
    })),
  })
  const discYs = (xml: string) =>
    blocks(xml, '<p:sp>')
      .filter((b) => b.includes('prst="ellipse"'))
      .map(offY)

  it('lights rows never overlap and stay in the chart box', async () => {
    const r = await render(view({ kind: 'fleet', charts: [rowsOf(20)] }), () => 2)
    const ys = discYs(r.xml)
    expect(ys.length).toBeGreaterThan(5)
    for (const [i, y] of ys.slice(1).entries())
      expect(y - (ys[i] ?? 0)).toBeGreaterThanOrEqual(0.3 * EMU - 1)
    expect((ys.at(-1) ?? 0) + 0.2 * EMU).toBeLessThanOrEqual(6.5 * EMU)
  })

  it('lights drop rows that do not fit and say how many', async () => {
    const r = await render(view({ kind: 'fleet', charts: [rowsOf(30)] }), () => 2)
    const shown = discYs(r.xml).length
    expect(shown).toBeLessThan(30)
    expect(r.xml).toContain(`+${30 - shown} systems: Excel tab Systems`)
    const note = blocks(r.xml, '<p:sp>').find((b) => b.includes('Excel tab Systems')) ?? ''
    const last =
      blocks(r.xml, '<p:sp>')
        .filter((b) => b.includes('prst="ellipse"'))
        .at(-1) ?? ''
    const h = Number(/<a:ext cx="\d+" cy="(\d+)"/.exec(last)?.[1])
    expect(offY(last) + h).toBeLessThanOrEqual(offY(note))
  })

  it('lights with a sheet name that tab in the overflow note', async () => {
    const chart = { ...rowsOf(30), sheet: 'Protection' } as Chart
    const r = await render(view({ kind: 'protection', charts: [chart] }), () => 2)
    const shown = discYs(r.xml).length
    expect(r.xml).toContain(`+${30 - shown} rows: Excel tab Protection`)
    expect(r.xml).not.toContain('Excel tab Systems')
  })

  it('a lights row label links to its slide', async () => {
    const r = await render(view({ kind: 'fleet', charts: [rowsOf(2)] }), () => 7)
    const label = blocks(r.xml, '<p:sp>').find((b) => b.includes('HOST0')) ?? ''
    expect(label).toContain('hlinksldjump')
  })
})

describe('renderView wrapped rows', () => {
  it('note clears the wrapped last shown row and stays above the footnote', async () => {
    const rows = Array.from({ length: 40 }, (_, i) => [`r${i}${'x'.repeat(117)}`, 'y'.repeat(120)])
    const r = await render(view({ charts: [bar], tables: [{ headers: ['A', 'B'], rows }] }))
    const shown = (r.xml.match(/<a:t>r\d+/g) ?? []).length
    expect(shown).toBeGreaterThan(0)
    expect(shown).toBeLessThan(40)
    const frame = blocks(r.xml, '<p:graphicFrame>').find((b) => b.includes('a:tbl')) ?? ''
    const note = blocks(r.xml, '<p:sp>').find((b) => b.includes('Truncated')) ?? ''
    const twoLines = (SLIDE_BODY.rowH + SLIDE_BODY.lineH) * EMU
    expect(offY(note)).toBeGreaterThanOrEqual(
      offY(frame) + SLIDE_BODY.rowH * EMU + shown * twoLines - 1,
    )
    expect(offY(note)).toBeLessThanOrEqual(6.85 * EMU)
  })

  it('prints only the note when no row fits, and nothing below the body', async () => {
    const tables = [
      { headers: ['A'], rows: Array.from({ length: 18 }, () => ['r']) },
      { headers: ['B'], rows: [['late-1'], ['late-2']], sheet: 'S2' },
    ]
    const r = await render(view({ tables }))
    expect(r.xml).toContain(t('common.truncated', { shown: 0, total: 2, sheet: 'S2' }))
    expect(r.xml).not.toContain('>B<')
    expect(lowest(r.xml)).toBeLessThanOrEqual(BODY_BOTTOM * EMU)
  })

  it('facts come before a cut table and every shape stays above the footnote', async () => {
    const facts = [1, 2, 3].map((n) => ({ label: `F${n}`, value: `V${n}` }))
    const rows = Array.from({ length: 40 }, (_, i) => [`row-${i}`])
    const r = await render(view({ facts, tables: [{ headers: ['A'], rows, sheet: 'S1' }] }))
    expect(r.xml).toContain('V3')
    expect(r.xml.indexOf('V3')).toBeLessThan(r.xml.indexOf('row-0'))
    expect(lowest(r.xml)).toBeLessThanOrEqual(BODY_BOTTOM * EMU)
  })

  it('a second table after a cut one keeps a pointer and nothing below the body', async () => {
    const big = (h: string) => ({
      headers: [h],
      rows: Array.from({ length: 40 }, (_, i) => [`${h}${i}`]),
      sheet: h,
    })
    const r = await render(view({ tables: [big('FIRST'), big('SECOND')] }))
    expect(r.xml).toContain(t('common.truncated', { shown: 0, total: 40, sheet: 'SECOND' }))
    expect(r.xml).not.toContain('SECOND0')
    expect(lowest(r.xml)).toBeLessThanOrEqual(BODY_BOTTOM * EMU)
  })
})
