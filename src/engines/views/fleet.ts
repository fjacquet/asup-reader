import type { DeckInput, SlideCtx } from '@/types/deck'
import { countLevel, emptyView, na, statusWord, systemLevel, uptimeDays, worstOf } from './helpers'
import { themeCols, themeTiles } from './themes'
import type { View } from './types'

// Local date (YYYY-MM-DD), like analyze.ts and the rules' local-time clock.
const localDate = (d: Date) => {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

export function titleView(input: DeckInput, { t }: SlideCtx): View {
  const findings = input.systems.flatMap((s) => s.analysis.findings)
  const worst = worstOf(input.systems.map(systemLevel))
  const none = input.systems.length === 0 // nothing analysed: unknown, never a green OK
  const red = countLevel(findings, 'red')
  const orange = countLevel(findings, 'orange')
  const epochs = input.systems
    .flatMap((s) => s.history.snapshots.map((n) => n.identity.generatedEpoch))
    .sort((a, b) => a - b)
  const day = (e: number | undefined) =>
    e === undefined ? undefined : localDate(new Date(e * 1000))
  const from = day(epochs[0])
  const to = day(epochs[epochs.length - 1])
  return {
    ...emptyView('title', 'title', t('fleet.titleSlide')),
    subtitle: [input.customer, localDate(input.now)].filter(Boolean).join(' · '),
    tiles: [
      {
        label: t('fleet.tile.status'),
        value: none ? t('deck.status.unknown') : statusWord(t, worst),
        tone: none ? 'unknown' : worst,
      },
      {
        label: t('fleet.tile.red'),
        value: String(red),
        tone: red > 0 ? 'red' : worst === 'unknown' ? 'unknown' : 'ok',
      },
      {
        label: t('fleet.tile.orange'),
        value: String(orange),
        tone: orange > 0 ? 'orange' : worst === 'unknown' ? 'unknown' : 'ok',
      },
      {
        label: t('fleet.tile.period'),
        value: from && to ? `${from} → ${to}` : t('common.notAvailable'),
        tone: 'primary',
      },
      ...(input.systems.length > 1
        ? [
            {
              label: t('fleet.systems', { count: input.systems.length }),
              value: String(input.systems.length),
              tone: 'primary' as const,
            },
          ]
        : []),
    ],
    tables: input.failedFiles.length
      ? [
          {
            title: t('fleet.failedFiles'),
            headers: [t('fleet.col.file'), t('fleet.col.reason')],
            rows: input.failedFiles.map((f) => [f.file, t(`ui.failedReason.${f.reason}`)]),
            sheet: 'Failed files',
          },
        ]
      : [],
  }
}

export function fleetView(input: DeckInput, ctx: SlideCtx): View {
  const { t, fmt } = ctx
  const levels = input.systems.map(systemLevel)
  const cols = ['status', 'hostname', 'model', 'ddos', 'uptime', 'used', 'factor', 'alerts']
  return {
    ...emptyView('fleet', 'fleet', t('fleet.overviewTitle')),
    charts: [
      {
        kind: 'lights',
        cols: themeCols(t),
        rows: input.systems.map((s, i) => ({
          label: s.history.latest.identity.hostname,
          link: `s${i}-summary`,
          cells: themeTiles(s, ctx, i),
        })),
      },
    ],
    tables: [
      {
        headers: cols.map((c) => t(`fleet.col.${c}`)),
        rows: input.systems.map((s, i) => {
          const id = s.history.latest.identity
          return [
            statusWord(t, levels[i] ?? 'ok'),
            na(t, id.hostname),
            na(t, id.model),
            na(t, id.ddosVersion),
            uptimeDays(t, id.uptime),
            fmt.pct(s.analysis.facts.capacity?.usedPct),
            fmt.factor(s.analysis.facts.compression?.totalFactor),
            s.fifer?.notProvided.includes('alerts')
              ? t('fifer.notProvided.value')
              : String(s.analysis.facts.alerts.length),
          ]
        }),
        tones: levels,
        sheet: 'Systems',
      },
    ],
  }
}

export function fleetAttentionView(input: DeckInput, { t }: SlideCtx): View {
  return {
    ...emptyView('fleetAttention', 'fleetAttention', t('fleet.attentionTitle')),
    charts: [
      {
        kind: 'bar',
        horizontal: true,
        categories: input.systems.map((s) => na(t, s.history.latest.identity.hostname)),
        series: (['red', 'orange'] as const).map((level) => ({
          name: t(`fleet.col.${level}`),
          values: input.systems.map((s) => countLevel(s.analysis.findings, level)),
          tone: level,
        })),
      },
    ],
    tables: [
      {
        headers: ['hostname', 'red', 'orange'].map((c) => t(`fleet.col.${c}`)),
        rows: input.systems.map((s) => [
          na(t, s.history.latest.identity.hostname),
          String(countLevel(s.analysis.findings, 'red')),
          String(countLevel(s.analysis.findings, 'orange')),
        ]),
        tones: input.systems.map(systemLevel),
        sheet: 'Attention',
      },
    ],
  }
}
