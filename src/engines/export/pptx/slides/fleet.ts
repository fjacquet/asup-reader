import { statusWord, worstLevel } from '@engines/views/helpers'
import type PptxGenJS from 'pptxgenjs'
import type { DeckInput, SlideCtx } from '@/types/deck'
import { addStatusTile, levelColor } from '../layout'
import { addTable, addTitledSlide, TABLE_MAX_ROWS } from '../primitives'
import { FONT, SLIDE_H, SLIDE_W, THEME } from '../theme'

// The overview column is narrow; the full uptime is on the identity slide.
const shortUptime = (u?: string) => (u && u.length > 24 ? `${u.trim().slice(0, 23)}…` : u)
// Local date (YYYY-MM-DD), like analyze.ts and the rules' local-time clock.
const localDate = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}
const FAILED_MAX = 3
const OVERVIEW_MAX = 8

export function addTitleSlide(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t } = ctx
  const slide = addTitledSlide(
    pptx,
    t('fleet.titleSlide'),
    t('fleet.subtitle', { customer: input.customer, date: localDate(input.now) }),
  )
  const ids = input.systems.flatMap((s) => s.history.snapshots.map((n) => n.identity))
  const tile = { y: 2.6, w: 5.5, h: 1.6, color: THEME.teal }
  addStatusTile(slide, {
    ...tile,
    x: 0.5,
    value: String(input.systems.length),
    label: t('fleet.systems', { count: input.systems.length }),
  })
  if (ids.length) {
    const sorted = [...ids].sort((a, b) => a.generatedEpoch - b.generatedEpoch)
    const from = localDate(new Date((sorted[0]?.generatedEpoch ?? 0) * 1000))
    const to = localDate(new Date((sorted[sorted.length - 1]?.generatedEpoch ?? 0) * 1000))
    addStatusTile(slide, {
      ...tile,
      x: 6.5,
      value: `${from} → ${to}`,
      label: t('fleet.period', { from, to }),
    })
  }
}

export function addFleetOverview(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const uptimeDays = (u?: string) => {
    const n = /\bup\s+(\d+)\s+days?\b/.exec(u ?? '')?.[1]
    return n ? t('fleet.uptimeDays', { count: Number(n) }) : undefined
  }
  const slide = addTitledSlide(pptx, t('fleet.overviewTitle'))
  const levels = input.systems.map((s) => worstLevel(s.analysis.findings))
  const rows = input.systems.map((s, i) => {
    const id = s.history.latest.identity
    return [
      statusWord(t, levels[i] ?? 'ok'),
      id.hostname,
      id.model,
      id.ddosVersion,
      uptimeDays(id.uptime) ?? shortUptime(id.uptime) ?? t('common.notAvailable'),
      fmt.pct(s.analysis.facts.capacity?.usedPct),
      fmt.factor(s.analysis.facts.compression?.totalFactor),
      String(s.analysis.facts.alerts.length),
    ]
  })
  const cols = ['status', 'hostname', 'model', 'ddos', 'uptime', 'used', 'factor', 'alerts']
  addTable(
    slide,
    cols.map((c) => t(`fleet.col.${c}`)),
    rows,
    {
      y: 1.3,
      maxRows: OVERVIEW_MAX,
      note: (shown, total) => t('common.truncated', { shown, total, sheet: 'Systems' }),
      colors: levels.map(levelColor),
      fontSize: 12,
    },
  )
  const failed = input.failedFiles
  if (failed.length) {
    const shown = failed.slice(0, FAILED_MAX)
    const cut = failed.length > shown.length
    const noteLine = t('common.truncated', {
      shown: shown.length,
      total: failed.length,
      sheet: 'Failed files',
    })
    slide.addText(
      [
        t('fleet.failedFiles'),
        ...shown.map((f) => `${f.file}: ${f.reason}`),
        ...(cut ? [noteLine] : []),
      ].join('\n'),
      {
        x: 0.5,
        y: SLIDE_H - 1.6,
        w: SLIDE_W - 1,
        h: 1,
        fontFace: FONT,
        fontSize: 10,
        color: THEME.grey,
        valign: 'top',
      },
    )
  }
}

export function addFleetAttention(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t } = ctx
  const slide = addTitledSlide(pptx, t('fleet.attentionTitle'))
  const levels = input.systems.map((s) => worstLevel(s.analysis.findings))
  const rows = input.systems.map((s) => {
    const n = (level: string) => String(s.analysis.findings.filter((f) => f.level === level).length)
    return [s.history.latest.identity.hostname, n('red'), n('orange')]
  })
  addTable(
    slide,
    ['hostname', 'red', 'orange'].map((c) => t(`fleet.col.${c}`)),
    rows,
    {
      y: 1.3,
      maxRows: TABLE_MAX_ROWS,
      note: (shown, total) => t('common.truncated', { shown, total, sheet: 'Attention' }),
      colors: levels.map(levelColor),
    },
  )
}
