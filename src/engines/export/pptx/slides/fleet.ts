import type PptxGenJS from 'pptxgenjs'
import type { DeckInput, SlideCtx } from '@/types/deck'
import { addTable, addTitledSlide, TABLE_MAX_ROWS, worstLevel } from '../primitives'
import { FONT, LEVEL_COLOR, SLIDE_H, SLIDE_W, THEME } from '../theme'

export function addTitleSlide(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const slide = addTitledSlide(
    pptx,
    t('fleet.titleSlide'),
    t('fleet.subtitle', { customer: input.customer, date: input.now.toISOString().slice(0, 10) }),
  )
  const ids = input.systems.flatMap((s) => s.history.snapshots.map((n) => n.identity))
  const lines = [t('fleet.systems', { count: input.systems.length })]
  if (ids.length) {
    const sorted = [...ids].sort((a, b) => a.generatedEpoch - b.generatedEpoch)
    lines.push(
      t('fleet.period', {
        from: fmt.date(sorted[0]?.generatedOn),
        to: fmt.date(sorted[sorted.length - 1]?.generatedOn),
      }),
    )
  }
  slide.addText(lines.join('\n'), {
    x: 0.5,
    y: 2.5,
    w: SLIDE_W - 1,
    h: 1.5,
    fontFace: FONT,
    fontSize: 20,
    color: THEME.darkText,
  })
}

export function addFleetOverview(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t, fmt } = ctx
  const slide = addTitledSlide(pptx, t('fleet.overviewTitle'))
  const levels = input.systems.map((s) => worstLevel(s.analysis.findings))
  const rows = input.systems.map((s, i) => {
    const id = s.history.latest.identity
    return [
      t(`fleet.level.${levels[i] ?? 'ok'}`),
      id.hostname,
      id.model,
      id.ddosVersion,
      id.uptime ?? t('common.notAvailable'),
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
      maxRows: TABLE_MAX_ROWS,
      note: (shown, total) => t('common.truncated', { shown, total, sheet: t('fleet.sheet') }),
      colors: levels.map((l) => LEVEL_COLOR[l]),
    },
  )
  if (input.failedFiles.length)
    slide.addText(
      `${t('fleet.failedFiles')}\n${input.failedFiles.map((f) => `${f.file}: ${f.reason}`).join('\n')}`,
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

export function addFleetAttention(pptx: PptxGenJS, input: DeckInput, ctx: SlideCtx): void {
  const { t } = ctx
  const slide = addTitledSlide(pptx, t('fleet.attentionTitle'))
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
      note: (shown, total) => t('common.truncated', { shown, total, sheet: t('fleet.sheet') }),
    },
  )
}
